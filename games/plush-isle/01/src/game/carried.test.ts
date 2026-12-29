import assert from 'node:assert/strict';
import test from 'node:test';
import { adjacent, col, row, SIDE, type Move } from './board';
import { fallExchange } from './fall';
import { indirect, Journey, PIN_REACH, pinAt, popDuration, unravel } from './flight';
import { threadAt } from './feedback';
import { allLegs, compileLeg, flights, type Flight } from './levels';
import { action, editorCode, firstGoals, hasExchange, options, playPocket } from './pocket';
import { HZ } from './sand';

const at = (l: Flight, code: number) => (l.top + Math.floor(code / 10) - 1) * SIDE + l.left + code % 10 - 1;
const initial = (l: Flight) => ({ board: l.board, pins: l.pins, goals: firstGoals(l) });
function play(game: Journey, a: number, b: number) {
  assert.ok(game.trySwap(a, b));
  for (let frame = 0; game.swap && frame < 12 * HZ; frame++) game.step();
  assert.ok(!game.swap);
}

test('第 23 关先让出蓝花，再把绿叶推回成线。两手之间横梭没有易主', () => {
  const l = flights[22], g = new Journey(l), a = at(l, 53), b = at(l, 54);
  const before = initial(l);
  const first = g.preview(a, b)!;
  assert.equal(g.board[a], 'L');
  assert.equal(g.board[b], 'F');
  assert.deepEqual(first.cleared, [a, a + SIDE, a + 2 * SIDE]);
  assert.equal(first.fired, undefined);
  assert.equal(g.cost(first), g.shortest);
  assert.equal(g.pins[0].cell, a);
  play(g, a, b);
  assert.equal(g.board[b], 'L');
  assert.equal(g.goals.need, 4);
  assert.deepEqual(g.pins.map(p => [p.item, editorCode(l, p.cell)]), [['shuttle', 54], ['kite', 55]]);
  const retained = g.pins;
  assert.ok(threadAt(g, b)?.fired?.some(f => f.item === 'shuttle'));
  const second = g.preview(b, a)!;
  assert.ok(g.cost(second) <= g.remaining);
  assert.deepEqual(second.fired?.map(f => [f.item, f.cell, f.extra.length]),
    [['shuttle', a, 6], ['kite', b + 1, 2]]);
  assert.equal(new Set(second.cleared).size, 11);
  const hit = (cell: number) => unravel(second, second.cleared.indexOf(cell));
  assert.equal(pinAt(second, 0), hit(a));
  assert.equal(pinAt(second, 1), hit(b + 1));
  assert.ok(pinAt(second, 1) >= pinAt(second, 0) + PIN_REACH);
  assert.ok(hit(b + 1 - SIDE) >= pinAt(second, 1) + PIN_REACH);
  assert.deepEqual(second.cleared.filter((_, i) => !indirect(second, i)), [a - SIDE, a, a + SIDE]);
  play(g, b, a);
  assert.equal(g.pins.length, 0);
  assert.deepEqual(g.arrival.charms, ['shuttle', 'kite']);
  g.undo();
  assert.deepEqual(g.pins, retained);
  assert.deepEqual(g.arrival.charms, []);
  g.undo();
  assert.deepEqual({ board: g.board, pins: g.pins, goals: g.goals }, before);
  play(g, b, a);
  assert.deepEqual(g.pins, retained);
});

test('每种道具第一次登场都用最短路示范从绣片本身推入，命中位置是终点', () => {
  const seen = new Set<string>();
  for (const l of allLegs) for (const p of l.pins) {
    if (seen.has(p.item)) continue;
    seen.add(p.item);
    const g = new Journey(l);
    const m = g.advice.next!;
    assert.ok(l.demonstrate, p.item);
    assert.equal(m.a, p.cell, p.item);
    assert.equal(g.cost(m), g.shortest);
    assert.ok(m.fired?.some(f => f.item === p.item && f.cell === m.b && f.extra.length), p.item);
    assert.equal(threadAt(g, p.cell), m);
  }
  assert.equal(seen.size, 12);
});

test('独立繁星花可与任意相邻绣片交换，炸落点九宫格，落下不自爆', () => {
  const l = flights[56], g = new Journey(l);
  const flower = l.board.indexOf('B');
  const near = g.advice.choices.filter(m => m.a === flower || m.b === flower);
  assert.equal(near.length, 4);
  assert.ok(hasExchange(l.board));
  for (const m of near) {
    assert.equal(m.a, flower);
    const blast = m.fired!.find(f => f.item === 'bloom')!;
    assert.equal(blast.cell, m.b);
    assert.ok(blast.extra.every(i => Math.abs(col(i) - col(m.b)) <= 1 && Math.abs(row(i) - row(m.b)) <= 1));
    assert.equal(new Set(m.cleared).size, m.cleared.length);
    assert.deepEqual(g.preview(m.b, m.a)?.fired, m.fired);
    assert.ok(g.cost(m) <= g.remaining);
  }
  assert.equal(g.preview(flower, flower + SIDE + 1), null);
  const m = g.advice.next!;
  assert.equal(m.cleared.length, 9);
  play(g, m.a, m.b);
  assert.ok(!g.board.includes('B') && !g.pins.length);
  g.undo();
  assert.equal(g.board[flower], 'B');
  const pocket = { flow: 'down' as const, exits: [1] };
  const sample = { rows: ['BLF', 'HFL', 'FHH'], route: {}, pocket };
  const f = compileLeg(sample);
  const down = fallExchange(f.pins, f.board, at(f, 21), at(f, 31), true)!;
  const after = playPocket(f, initial(f), down, false);
  assert.equal(after.board[at(f, 21)], 'B');
  assert.equal(after.pins[0].cell, at(f, 21));
  assert.throws(() => compileLeg({ ...sample, pins: [[11, 'shuttle']] }), /独立绣片/);
  assert.throws(() => compileLeg({ ...sample, pins: [[13, 'bloom']] }), /繁星花/);
});

test('横梭能引爆边缘的繁星花，反过来也能炸到刚换位的横梭，每片只计一次', () => {
  const rows = ['HHFLC', 'HLHPB', 'FHLFP'];
  const pocket = { flow: 'down' as const, exits: [2], collect: ['P', 2] as ['P', number] };
  for (const viaFlower of [false, true]) {
    const from = viaFlower ? 24 : 12, to = viaFlower ? 25 : 22;
    const l = compileLeg({ rows, route: {}, pins: [[from, 'shuttle']], pocket });
    const m = fallExchange(l.pins, l.board, at(l, from), at(l, to), true)!;
    const log = m.fired!.map(f => [f.item, editorCode(l, f.cell), f.extra.length]);
    assert.deepEqual(log, viaFlower
      ? [['bloom', 24, 8], ['shuttle', 25, 2]]
      : [['shuttle', 22, 2], ['bloom', 25, 4]]);
    assert.equal(new Set(m.cleared).size, m.cleared.length);
    const turn = playPocket(l, initial(l), m, false);
    assert.equal(turn.goalsByWave[0].need, 0);
    assert.equal(turn.pins.length, 0);
    assert.ok(!turn.board.includes('B'));
  }
});

test('吸铁石随红心换位后，按新中心找最近的两枚红心，原地的绿叶不参与', () => {
  const l = compileLeg({
    rows: ['HHFHP', 'HLHPF', 'FHLFP'], route: {}, pins: [[12, 'horseshoe']],
    pocket: { flow: 'down', exits: [2], collect: ['H', 6] },
  });
  const m = fallExchange(l.pins, l.board, at(l, 12), at(l, 22), true)!;
  assert.deepEqual(m.fired, [{ item: 'horseshoe', cell: at(l, 22), extra: [at(l, 32), at(l, 11)] }]);
  assert.equal(m.after[at(l, 12)], 'L');
  assert.equal(m.after[at(l, 14)], 'H');
  assert.equal(playPocket(l, initial(l), m).goalsByWave[0].need, 1);
});

test('全部首手正划、反划一致。交换、压实和重排都跟着承载者，缎带按交换后的位置受邻消', () => {
  const flows = new Set<string>();
  let saved = 0;
  for (const l of allLegs) {
    const state = initial(l);
    for (const m of options(state)) {
      const t = playPocket(l, state, m);
      const back = fallExchange(l.pins, l.board, m.b, m.a, true)!;
      assert.equal(action(m.a, m.b), action(back.a, back.b));
      const reverse = playPocket(l, state, back);
      assert.deepEqual([t.board, t.pins, t.goals], [reverse.board, reverse.pins, reverse.goals]);
      function trace(cell: number, layers?: number) {
        const color = l.board[cell];
        const move = ({ a, b }: Pick<Move, 'a' | 'b'>) => { if (cell === a) cell = b; else if (cell === b) cell = a; };
        for (const wave of t.waves) {
          move(wave.match);
          if (wave.match.cleared.includes(cell)) return;
          if (layers && wave.match.cleared.some(i => adjacent(cell, i))) {
            layers--;
            if (!layers) return;
          }
          cell += wave.shift[cell];
          assert.equal(wave.board[cell], color);
        }
        if (t.shuffle) move(t.shuffle);
        assert.equal(t.board[cell], color);
        return { cell, layers };
      }
      for (const { match } of t.waves) {
        const end = popDuration(match);
        assert.ok(Number.isFinite(end));
        match.fired?.forEach((f, k) => {
          assert.equal(pinAt(match, k), unravel(match, match.cleared.indexOf(f.cell)));
          for (const cell of f.extra) {
            const hit = unravel(match, match.cleared.indexOf(cell));
            assert.ok(hit >= pinAt(match, k) + PIN_REACH && hit < end);
          }
        });
      }
      const pins = l.pins.flatMap(p => {
        const end = trace(p.cell);
        if (!end) return [];
        if (m.a === p.cell || m.b === p.cell) saved++;
        flows.add(l.pocket!.flow);
        return [[end.cell, p.item]];
      });
      assert.deepEqual(t.pins.map(p => [p.cell, p.item]), pins);
      assert.deepEqual(t.goals.bows, state.goals.bows.flatMap(b => trace(b.cell, b.layers) ?? []));
    }
  }
  assert.equal(flows.size, 4);
  assert.ok(saved > 0);
});

test('落下后没有组合，免费重排从 21 换到 23，绣扣和剩余缎带与同一枚红心一起走', () => {
  const l = compileLeg({
    rows: ['HHL', 'HLH', 'FHL'], route: {}, pins: [[11, 'shuttle']],
    pocket: { flow: 'down', exits: [1], bows: [[11, 2]] },
  });
  const m = fallExchange(l.pins, l.board, at(l, 12), at(l, 22), true)!;
  const turn = playPocket(l, initial(l), m);
  assert.equal(turn.shuffle?.a, at(l, 21));
  assert.equal(turn.shuffle?.b, at(l, 23));
  assert.equal(turn.waves[0].pins[0].cell, at(l, 21));
  assert.equal(turn.goalsByWave[0].bows[0].cell, at(l, 21));
  assert.equal(turn.board[at(l, 23)], 'H');
  assert.equal(turn.pins[0].cell, at(l, 23));
  assert.deepEqual(turn.goals.bows, [{ cell: at(l, 23), layers: 1 }]);
  assert.ok(hasExchange(turn.board));
});
