import assert from 'node:assert/strict';
import { isPatch, SIDE, type Board } from '../src/game/board';
import { dropBy, Journey } from '../src/game/flight';
import { makeSamples } from '../src/game/samples';
import { GRAIN } from '../src/game/sand';
import { stableStart } from '../src/game/fall';
import { cellNumber } from './wet-run';

type Pair = [number, number];
const pieces = (board: Board) => [...board].filter(isPatch).length;
const stats = { boards: 0, paths: 0, wins: 0, stops: 0, chains: 0, saves: 0, moves: 0, ticks: 0 };

function tick(g: Journey) {
  g.step();
  stats.ticks++;
  const fall = g.swap?.fall;
  if (!fall) return;
  // 用动画落点反算列顶，逐粒检查下坠中的绣片是否被穿透。
  const top = Array<number>(SIDE).fill(Infinity);
  for (const [i, n] of fall.wave.distance.entries()) {
    if (!isPatch(fall.wave.match.after[i])) continue;
    const y = (Math.floor(i / SIDE) + 1 + dropBy(n, fall.age)) * GRAIN;
    top[i % SIDE] = Math.min(top[i % SIDE], y);
  }
  for (const grain of g.sand.grains) assert.ok(grain.y < top[Math.floor(grain.x / GRAIN)]);
  assert.equal(g.sand.escaped, 0);
}

function until(g: Journey, done: () => boolean) {
  for (let k = 0; !done(); k++) {
    if (k > 900) throw new Error('动画或排砂超时 ' + g.level.name);
    tick(g);
  }
}

for (const sample of makeSamples()) for (const rule of ['fixed', 'fall'] as const) {
  const level = sample[rule];
  const name = sample.label + ' ' + rule;
  const paths: Pair[][] = [];
  const line = (path: Pair[]) => path.map(pair => pair.map(i => cellNumber(level, i)).join('-')).join(' ');
  const first = new Journey(level);
  const hint = first.advice.next!;
  assert.ok(first.shortest <= first.remaining);
  const winning: number[] = [];
  stats.boards++;

  function replay(path: Pair[], rush: boolean) {
    let chain = false, regroup = false;
    const g = new Journey(level);
    const grains = g.sand.grains.length;
    for (const [k, pair] of path.entries()) {
      const count = pieces(g.board), prior = g.board;
      assert.equal(g.turns, k);
      assert.equal(g.trySwap(...pair, rush ? 1 : 0), true, name + ' ' + line(path));
      stats.moves++;
      until(g, () => {
        if (g.shuffling) regroup = true;
        if (g.swap?.match && g.swap.a < 0) chain = true;
        return !g.swap;
      });
      assert.equal(g.turns, k + 1);
      assert.ok(pieces(g.board) < count);
      assert.equal(count - pieces(g.board), g.last!.cells.length);
      for (const cell of g.last!.cells) assert.ok(isPatch(prior[cell]) && g.board[cell] === '.');
      if (level.falling) assert.ok(stableStart(g.board));
      assert.equal(g.sand.grains.length, grains);
      assert.equal(g.advice.connected, g.leaving, name + ' ' + line(path));
      if (!rush || k === path.length - 1) until(g, () => !!g.outcome || g.sand.settled);
      assert.equal(g.advice.connected, !!g.outcome, name + ' ' + line(path));
      if (!g.outcome) {
        for (const [i, c] of [...g.board].entries()) {
          if (isPatch(c)) assert.ok(!g.sand.containsSand(i), name + ' 砂穿透绣片 ' + i);
        }
      }
    }
    if (rush) {
      if (regroup) stats.saves++;
      if (chain) stats.chains++;
    }
    return g;
  }

  function visit(path: Pair[]) {
    const g = replay(path, false);
    if (g.outcome || g.docked) {
      assert.ok(!g.stranded, name + ' 断路 ' + line(path));
      paths.push(path);
      if (g.outcome) {
        assert.ok(g.sand.escaped > 0);
        winning.push(path.length);
        stats.wins++;
      } else {
        assert.equal(g.remaining, 0);
        stats.stops++;
      }
      const fast = replay(path, true);
      assert.equal(fast.board, g.board, name + ' 连划落点不同 ' + line(path));
      assert.equal(fast.outcome, g.outcome);
      assert.deepEqual(fast.pins, g.pins);
      assert.deepEqual(fast.sand.wheels, g.sand.wheels);
      return;
    }
    assert.ok(g.playable && g.canSuggest && g.advice.choices.length, name + ' 没有下一手 ' + line(path));
    const best = Math.min(...g.advice.choices.map(m => g.cost(m)));
    assert.equal(best, g.advice.length);
    assert.equal(g.cost(g.advice.next!), best);
    for (const m of g.advice.choices) visit([...path, [m.a, m.b]]);
  }

  visit([]);
  assert.equal(Math.min(...winning), first.shortest);
  stats.paths += paths.length;
  console.log(name, '走法', paths.length, '通关', winning.length, '最短', first.shortest, '提示首手', line([[hint.a, hint.b]]));
}
console.log(stats);
