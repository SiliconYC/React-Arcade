import assert from 'node:assert/strict';
import test from 'node:test';
import { SIDE, type Color } from './board';
import { allLegs, trips } from './levels';
import { discover, lessonKey, lessons, readLessons, readRelay, remember, type Arm, type Topic } from './lessons';
import { cascade, fallChoices, fallExchange, pack, stableStart } from './fall';
import { firstGoals, playPocket } from './pocket';
import { items } from './items';
import { example, sampleMove } from './teaching';
import { swatch } from '../view/cross-stitch';

function inspect(number: number, leg: number, from: number, to: number) {
  const level = trips[number - 1].legs[leg - 1];
  const at = (code: number) => (level.top + Math.floor(code / 10) - 1) * SIDE + level.left + code % 10 - 1;
  const m = fallExchange(level.pins, level.board, at(from), at(to), true)!;
  const { waves } = playPocket(level, { board: level.board, pins: level.pins, goals: firstGoals(level) }, m);
  return waves.map(({ match }, i) => ({ kind: 'contact' as const, move: match, board: i ? waves[i - 1].board : level.board }));
}

test('第 23 关普通三连不收录。第二段横竖同消才解锁，朝向、颜色与玩家的一手相符', () => {
  for (const step of inspect(23, 1, 53, 54)) assert.deepEqual(discover(step, new Set()), []);
  const [hit] = inspect(23, 2, 56, 57);
  const fresh = discover(hit, new Set(['item:shuttle']));
  assert.equal(fresh.length, 1);
  assert.deepEqual(fresh[0].cross, { color: 'M', x: -1, y: 0 });
  assert.deepEqual(discover(inspect(23, 2, 57, 56)[0], new Set(['item:shuttle'])), fresh);
  assert.deepEqual(discover(hit, new Set(['shape:puff', 'item:shuttle'])), []);
  assert.deepEqual(discover({ kind: 'opening', ...trips[56].legs[0] }, new Set()).map(l => l.id), ['item:bloom']);
});

test('第 19 关开局见纸风车，第一手横四连，落稳后出田字、两个交点，同一招只讲一次', () => {
  const [before, after] = inspect(19, 1, 45, 55);
  assert.equal(before.move.fired?.[0].item, 'kite');
  const opening = { kind: 'opening' as const, ...trips[18].legs[0] };
  const [kite] = discover(opening, new Set());
  assert.equal(kite.id, 'item:kite');
  assert.equal(kite.color, 'F');
  assert.deepEqual(discover(opening, new Set([kite.id])), []);
  assert.deepEqual(discover(before, new Set([kite.id])).map(l => [l.id, l.color]), [['shape:row', 'F']]);
  assert.deepEqual(discover(before, new Set(['shape:row'])), [kite]);
  assert.equal(after.move.sweeps?.filter(s => s.shape === 'puff').length, 2);
  assert.deepEqual(discover(after, new Set()).map(l => l.id), ['shape:square', 'shape:puff']);
  assert.deepEqual(discover(after, new Set(['shape:square']))[0].cross, { color: 'M', x: 1, y: 0 });
  assert.deepEqual(discover(after, new Set(['shape:puff'])).map(l => l.id), ['shape:square']);
});

test('图鉴沿用原有交叉爆破记录，接力保存首次命中的实盘，不影响通关、偏好或未上线条目', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map([['plush-isle:journeys:v3', 'old'], ['plush-isle:guide:v1:item:later', '1'],
    [lessonKey('shape:puff'), '1']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true,
    value: { getItem: (k: string) => data.get(k), setItem: (k: string, v: string) => data.set(k, v) } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  assert.deepEqual([...readLessons()], ['shape:puff']);
  remember('item:kite');
  assert.equal(data.get('plush-isle:journeys:v3'), 'old');
  assert.equal(data.get(lessonKey('item:kite')), '1');
  const relay = firstRelay();
  assert.ok(relay);
  remember('combo:relay', relay);
  assert.deepEqual(readRelay(), relay);
  assert.equal(readLessons().size, 3);
  for (const text of ['{', '{}', JSON.stringify({ ...relay, next: { ...relay.next, cell: -1 } })]) {
    data.set(lessonKey('combo:relay') + ':sample', text);
    assert.equal(readRelay(), undefined);
    assert.deepEqual([...readLessons()], ['shape:puff', 'item:kite']);
  }
  Object.defineProperty(globalThis, 'localStorage', { get() { throw Error('unavailable'); } });
  assert.doesNotThrow(() => remember('shape:puff'));
  assert.equal(readLessons().size, 0);
});

function firstRelay() {
  const [event] = inspect(21, 1, 44, 45);
  return discover(event, new Set()).find(l => l.id === 'combo:relay')?.relay;
}

test('第 23 关先带走再推回才接力。两枚道具同时消失但没有互相命中时不教学', () => {
  const level = trips[22].legs[0];
  const [a, b] = discover({ kind: 'opening', ...level }, new Set());
  assert.deepEqual([a.id, b.id], ['item:shuttle', 'item:kite']);
  const known = new Set([a.id, b.id]);
  const [begin] = inspect(23, 1, 53, 54);
  const [wave] = cascade(level.pins, begin.move, level.pocket!.flow);
  const move = fallExchange(wave.pins, wave.board, begin.move.b, begin.move.a, true)!;
  const contact = { kind: 'contact' as const, board: wave.board, move };
  const fresh = discover(contact, known);
  assert.deepEqual(fresh.map(l => l.id), ['combo:relay']);
  const { first, next, board } = fresh[0].relay!;
  assert.deepEqual([first.item, next.item, board[first.cell]], ['shuttle', 'kite', 'L']);
  assert.ok(first.extra.includes(next.cell));
  assert.deepEqual(example(fresh[0]).next, next);
  const independent = { ...move, fired: [ { ...first, extra: [] }, next ] };
  assert.deepEqual(discover({ ...contact, move: independent }, known), []);
  known.add('combo:relay');
  assert.deepEqual(discover(contact, known), []);
});

test('所有主线航段的开局与首手可触及全部教学，每轮只登记真实出现的规则，旧记录可去重', () => {
  const seen = new Set<Topic>();
  const ids = lessons.map(l => l.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids.filter(id => id.startsWith('item:')).sort(), Object.keys(items).map(id => 'item:' + id).sort());
  for (const level of allLegs) {
    const start = { kind: 'opening' as const, board: level.board, pins: level.pins };
    const unlocked = discover(start, new Set());
    assert.deepEqual(unlocked.map(l => l.id), [...new Set(level.pins.map(p => 'item:' + p.item))]);
    for (const l of unlocked) seen.add(l.id);
    for (const move of fallChoices(level.pins, level.board, true)) {
      let board = level.board;
      for (const wave of cascade(level.pins, move, level.pocket!.flow)) {
        const contact = { kind: 'contact' as const, move: wave.match, board };
        const found = discover(contact, new Set());
        assert.equal(found.length, new Set(found.map(l => l.id)).size);
        for (const entry of found) {
          if (entry.id === 'combo:relay') {
            const demo = example(entry);
            assert.ok(demo.tiles.some(t => t.cell === demo.pin!.cell));
            for (const cell of [demo.to, ...demo.extra, ...demo.next!.extra]) {
              const pt = demo.at(cell);
              assert.ok(Math.max(Math.abs(pt.x), Math.abs(pt.y)) < demo.size / 2);
            }
          }
          seen.add(entry.id);
        }
        assert.deepEqual(discover(contact, seen), []);
        board = wave.board;
      }
    }
  }
  assert.deepEqual(seen, new Set(ids));
});

test('所有演示都从合法盘面交换。六种颜色、五连两个方向及每件道具的额外命中与实机一致', () => {
  const targets: Record<string, number> = { square: 1, row: 2, column: 2, prism: 4 };
  const itemHits = [4, 2, 3, 3, 2, 3, 4, 4, 2, 3, 5, 8];
  for (const { id, caption } of lessons) {
    assert.ok(caption.length <= 12);
    if (id === 'combo:relay' || id === 'shape:puff') continue;
    for (const vertical of id === 'shape:prism' ? [false, true] : [false]) {
      for (const color of Array.from('FHLPMC') as Color[]) {
        const { swatch: s, match, pins, board } = sampleMove(id, color, vertical);
        assert.ok(stableStart(board), id);
        assert.deepEqual(new Set(match.cleared), new Set([...s.run, ...s.extra]), id);
        assert.equal(s.extra.length, s.pin ? itemHits[items[s.pin.item].icon] : targets[id.slice(6)], id);
        const reverse = fallExchange(pins, board, s.to, s.from, true)!;
        const fresh = discover({ kind: 'contact', move: reverse, board }, new Set());
        assert.deepEqual(fresh.map(l => l.id), [id]);
        if (id !== 'item:bloom') assert.equal(fresh[0].color, color);
        if (id === 'shape:prism') assert.equal(fresh[0].vertical, vertical);
        if (s.pin) assert.equal(s.pin.cell, s.to);
        if (id === 'item:horseshoe') {
          assert.deepEqual(s.extra.map(i => s.at(i)), [{ x: 0, y: 1 }, { x: -1, y: 2 }]);
          assert.equal([...match.after].filter(c => c === color).length, 1);
        }
        if (id === 'shape:square') assert.deepEqual(s.at(s.extra[0]), { x: 0, y: 2 });
      }
    }
  }
});

test('九种朝向的演示都能按正式规则先换位或下落再形成交点，范围始终是交点的九宫格', () => {
  const arms: Arm[] = [-1, 0, 1];
  for (const x of arms) for (const y of arms) {
    const { tiles, sourceX, sourceY, fall } = swatch({ x, y, color: 'F' });
    const center = (SIDE - 3) * SIDE + 5;
    const at = (i: number, j: number) => center + j * SIDE + i;
    const grid = Array<string>(SIDE * SIDE).fill('#');
    grid[center] = '.';
    for (const tile of tiles)
      grid[at(tile.x + sourceX * tile.move, tile.y + (fall ? -tile.move : sourceY * tile.move))] = tile.kind;
    const goal = tiles.filter(s => s.horizontal || s.vertical || s.near).map(s => at(s.x,s.y));
    if (fall) {
      const packed = pack(grid.join(''));
      for (const tile of tiles) assert.equal(packed.board[at(tile.x, tile.y)], tile.kind);
      assert.equal(goal.length, 9);
    } else {
      const match = fallExchange([], grid.join(''), center, at(sourceX, sourceY), true)!;
      assert.deepEqual(match.sweeps?.map(s => [s.shape, s.from]), [['puff', center]]);
      assert.deepEqual(new Set(match.cleared), new Set(goal));
    }
  }
});
