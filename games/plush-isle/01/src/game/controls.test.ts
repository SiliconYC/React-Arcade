import test from 'node:test';
import assert from 'node:assert/strict';
import { Journey } from './flight';
import { flights, allLegs, oldCell } from './classic';
import { Gesture } from '../view/gesture';
import { measure, slotAt } from '../view/layout';
import { mergeRescues, readBook, record, writeBook, type RecordBook } from '../progress';
import { col, row, SIDE } from './board';

test('从储砂层、外框和空槽不能起手。各航段每格的命中范围与绘制位置一致', () => {
  for (const level of allLegs) for (const [w, h, split] of [
    [320, 417], [320, 505], [390, 757], [568, 320, 1], [448, 320, 1],
    level.height >= 5 ? [480, 360, 1] : [480, 297], [844, 390, 1], [970, 928],
  ]) {
    const m = measure(w, h, !!split, level);
    const { x, y, unit: u } = m;
    const game = new Journey(level);
    const input = new Gesture(game, () => {});
    assert.ok(u >= 44, level.name + ' ' + w + '×' + h + ' ' + u);
    assert.ok(x >= .35 * u && x + (level.width + .35) * u <= w);
    assert.ok(y >= (.37 - m.trim) * u && y + (level.height + 1.4) * u <= h);
    for (const [cx, cy] of [[1, .5 + m.trim / 2], [-.02, 1], [level.width + .02, 2], [1, level.height + 1.02]]) {
      const a = x + cx * u, b = y + cy * u;
      assert.equal(slotAt(m, a, b), -1);
      assert.equal(input.down(2, a, b, m), false);
    }
    for (let r = 0; r < level.height; r++) for (let c = 0; c < level.width; c++) {
      const id = (level.top + r) * SIDE + c + level.left;
      const px = x + (c + .5) * u, py = y + (r + 1.5) * u;
      assert.equal(slotAt(m, px, py), id);
      assert.equal(input.down(1, px, py, m), level.board[id] !== '.');
      input.cancel();
    }
  }
});

test('用键盘入盘时保留教学和手动提示，平时只定位第一枚绣片', () => {
  const l = flights[5];
  const g = new Journey(l);
  const input = new Gesture(g, () => {});
  assert.ok(input.key('Enter'));
  assert.equal(input.cursor, l.board.search(/[HFLP]/));
  assert.notEqual(input.cursor, g.advice.next!.a);
  input.cancel();
  g.suggest();
  assert.ok(input.key('Enter'));
  assert.equal(input.cursor, g.advice.next!.a);
});

test('只在松手时提交换位。另一根手指不能抢走拖拽，取消不误触', () => {
  const game = new Journey(flights[0]);
  const input = new Gesture(game, () => {});
  const m = measure(390, 757, false, game.level);
  const x = m.x + 1.5 * m.unit, y = m.y + 2.5 * m.unit;
  assert.ok(input.down(1, x, y, m));
  assert.ok(!input.down(2, x, y, m));
  input.move(1, x + m.unit * .5, y, m);
  assert.equal(input.target, oldCell(38));
  for (let i = 0; i < 9; i++) game.step();
  assert.equal(input.moving!.progress, 1);
  assert.deepEqual(input.preview?.cleared, [31, 38, 45].map(oldCell));
  input.up(2, x + m.unit, y, m);
  assert.ok(input.active);
  assert.equal(game.started, false);
  input.cancel(1);
  for (let i = 0; i < 15; i++) game.step();
  assert.equal(input.moving, undefined);
  assert.equal(game.turns, 0);
  input.down(1, x, y, m);
  input.up(1, x + .21 * m.unit, y, m);
  assert.equal(game.started, false);
  input.down(1, x, y, m);
  input.up(1, x + m.unit, y, m);
  assert.ok(game.swap?.match);
  assert.ok(game.started);
});

test('不看文字、无需先唤醒提示，依次点选、键盘和拖拽都能走每种开局', () => {
  for (const level of allLegs) for (const { a, b, after } of new Journey(level).advice.choices) {
    for (const [i, j] of [[a, b], [b, a]]) {
      const m = measure(568, 320, true, level);
      const x = (id: number) => m.x + (col(id) - level.left + .5) * m.unit;
      const y = (id: number) => m.y + (row(id) - level.top + 1.5) * m.unit;
      for (const method of ['keyboard', 'tap', 'drag']) {
        const game = new Journey(level), input = new Gesture(game, () => {});
        if (method === 'keyboard') {
          input.cursor = i;
          const direction = j === i + 1 ? 'Right' : j === i - 1 ? 'Left' : j > i ? 'Down' : 'Up';
          for (const key of ['Enter', 'Arrow' + direction, ' ']) assert.ok(input.key(key));
        } else {
          input.down(5, x(i), y(i), m);
          if (method === 'tap') {
            input.up(5, x(i), y(i), m);
            input.down(5, x(j), y(j), m);
          }
          input.up(5, x(j), y(j), m);
        }
        assert.equal(game.swap?.match?.after, after);
      }
    }
  }
});

test('三关独立记进度。反复通关和选关不会丢掉已获救的兔子或静音偏好', () => {
  const empty: RecordBook = { muted: true, rescued: [false, false, false] };
  const once = record(empty, 1);
  assert.deepEqual(empty.rescued, [false, false, false]);
  assert.deepEqual(once.rescued, [false, true, false]);
  assert.equal(record(once, 1), once);
  assert.equal(record(once, flights.length), once);
  const all = record(record(once, 0), 2);
  assert.deepEqual(all, { muted: true, rescued: [true, true, true] });
});

test('同时打开两关，后完成的页面保留前一个页面的进度，合并不改变本次声音选择', () => {
  const first: RecordBook = { muted: true, rescued: [true, false, false] };
  const second: RecordBook = { muted: false, rescued: [false, true, false] };
  const both = mergeRescues(second, first);
  assert.deepEqual(both, { muted: false, rescued: [true, true, false] });
  assert.equal(mergeRescues(both, second), both);
  assert.deepEqual(mergeRescues(first, second), { ...both, muted: true });
  assert.deepEqual(second.rescued, [false, true, false]);
});

test('三关存档进入续章，保留静音和每关星星。跨页救到最后一只也不跳过未完成的关', t => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const key = 'plush-isle:rescue:v2';
  const values = new Map([[key, JSON.stringify({ muted: true, rescued: [true, true, true] })]]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, value: string) => values.set(k, value),
  } });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  const old = readBook();
  assert.deepEqual(old.rescued, flights.map((_, i) => i < 3));
  assert.ok(old.muted);
  writeBook(record(old, 11));
  writeBook(record(old, 3));
  const saved = readBook();
  assert.equal(saved.rescued.length, flights.length);
  assert.equal(saved.rescued.findIndex(s => !s), 4);
  assert.ok(saved.muted && saved.rescued[11]);
  for (const i of [-1, flights.length, NaN, .5]) assert.equal(record(saved, i), saved);
});
