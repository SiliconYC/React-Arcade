import test from 'node:test';
import assert from 'node:assert/strict';
import { Gesture } from '../view/gesture';
import { measure } from '../view/layout';
import { col, move as exchange, row } from './board';
import { Journey } from './flight';
import { flights, oldCell } from './classic';

function finger(cell = oldCell(30), level = 1) {
  const game = new Journey(flights[level]);
  const g = new Gesture(game, () => {});
  const m = measure(390, 757, false, game.level);
  const x = m.x + (col(cell) - game.level.left + .5) * m.unit;
  const y = m.y + (row(cell) - game.level.top + 1.5) * m.unit;
  const move = (dx: number, dy = 0) => g.move(1, x + dx * m.unit, y + dy * m.unit, m);
  const up = (dx: number, dy = 0) => g.up(1, x + dx * m.unit, y + dy * m.unit, m);
  const tick = (n = 10) => { while (n-- > 0) game.step(); };
  assert.ok(g.down(1, x, y, m));
  return { g, game, move, up, tick };
}

test('慢拖与快甩只差过渡时间，四个方向各只有一档。松手不依赖渲染帧', () => {
  for (const [x, y, target] of [[0, 1, oldCell(37)], [0, -1, oldCell(23)], [1, 0, oldCell(31)], [-1, 0, oldCell(29)]]) {
    const { g, game, move, up, tick } = finger();
    move(x * .2, y * .2);
    tick();
    assert.equal(g.target, -1);
    assert.equal(g.moving?.progress, 0);
    move(x * .5, y * .5);
    assert.equal(g.target, target);
    assert.deepEqual(g.preview, exchange(game.board, oldCell(30), target) ?? undefined);
    tick(3);
    assert.ok(g.moving!.progress > 0 && g.moving!.progress < 1);
    tick();
    assert.equal(g.moving?.progress, 1);
    move(x * 8, y * 8);
    tick(80);
    assert.equal(g.target, target);
    assert.equal(g.moving?.progress, 1);
    assert.equal(game.board, flights[1].board);
    assert.equal(game.sand.escaped, 0);
    up(x * 8, y * 8);
    assert.equal(game.swap?.b, target);
    const fast = finger();
    fast.up(3 * x, 3 * y);
    assert.equal(fast.game.swap?.b, target);
    tick(40);
    fast.tick(40);
    assert.equal(game.board, fast.game.board);
    assert.equal(fast.game.turns, Number(!!exchange(flights[1].board, oldCell(30), target)));
  }
});

test('斜向不猜，轻抖算点选。明确横向后绕到上方也不偷换档', () => {
  const diagonal = finger();
  diagonal.move(.5, -.48);
  diagonal.up(.6, -.64);
  assert.equal(diagonal.g.selected, -1);
  assert.ok(!diagonal.game.swap);
  const tap = finger();
  tap.up(.04, -.05);
  assert.equal(tap.g.selected, oldCell(30));
  const turn = finger();
  turn.move(.5, -.1);
  turn.move(.48, -.51);
  turn.up(0, -.95);
  assert.equal(turn.game.swap?.b, oldCell(31));
});

test('进退阈值不同，回中取消后不遗留点选或预览。下一次明确推向才换档', () => {
  const r = finger();
  r.move(.48);
  r.move(.25);
  assert.equal(r.g.target, oldCell(31));
  r.tick();
  r.move(.09);
  assert.equal(r.g.target, -1);
  assert.ok(!r.g.preview);
  r.up(.08);
  r.tick();
  assert.ok(!r.game.started && !r.game.swap);
  assert.equal(r.g.moving, undefined);
  assert.equal(r.g.selected, -1);
  const v = finger();
  v.move(.5);
  v.move(0);
  v.move(.02, -.45);
  v.up(.01, -.6);
  assert.equal(v.game.swap?.b, oldCell(23));
  const fast = finger();
  fast.move(.9);
  fast.move(-.9);
  fast.up(-.9);
  assert.ok(!fast.game.swap && !fast.game.started);
});

test('储砂层、空位和棋盘外没有档位。可以预选不成线的格子，但松手回弹', () => {
  for (const [i, level, dx, dy] of [[oldCell(22), 2, 3, 0], [oldCell(23), 1, 0, -3], [oldCell(29), 0, -2, 0], [oldCell(33), 0, 2, 0]]) {
    const { g, game, move, up } = finger(i, level);
    move(dx, dy);
    assert.equal(g.target, -1);
    up(dx, dy);
    assert.ok(!game.swap);
  }
  const r = finger(oldCell(29), 0);
  r.move(.49);
  assert.equal(r.g.target, oldCell(30));
  assert.equal(r.g.preview, undefined);
  r.tick();
  r.up(.5);
  assert.equal(r.game.swap?.match, null);
  r.tick(40);
  assert.equal(r.game.turns, 0);
  assert.equal(r.game.board, flights[0].board);
});

test('在第一道缺口落砂时就能预览第二手。取消后仍然保持第一手和真实的落砂', () => {
  const { game, g, up, tick } = finger(oldCell(29));
  up(0, -1);
  tick(30);
  assert.equal(game.turns, 1);
  assert.ok(!game.sand.settled);
  const board = game.board, before = game.sand.grains.map(gi => gi.y);
  const m = measure(390, 757, false, game.level);
  const x = m.x + .5 * m.unit, y = m.y + 2.5 * m.unit;
  assert.ok(g.down(3, x, y, m));
  g.move(3, x + m.unit, y, m);
  assert.equal(g.target, oldCell(30));
  assert.deepEqual(g.preview?.cleared, [oldCell(30), oldCell(37), oldCell(44)]);
  tick(90);
  assert.ok(game.sand.grains.some((gi, i) => gi.y > before[i]));
  assert.equal(game.sand.escaped, 0);
  g.cancel(4);
  assert.equal(g.target, oldCell(30));
  g.cancel(3);
  g.up(3, x + m.unit, y, m);
  tick();
  assert.equal(game.board, board);
  assert.equal(game.turns, 1);
});
