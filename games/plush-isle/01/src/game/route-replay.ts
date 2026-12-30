import { strict as assert } from 'node:assert';
import test from 'node:test';
import { col, move, moves, row, SIDE, validateBoard, type Board, type Move } from './board';
import { Journey, type Cue } from './flight';
import { CUP, cupCenter, cupEdge, OPEN_TICK } from './hardware';
import { advise } from './hint';
import { trips, type Flight } from './classic';
import { HEIGHT, HZ, Sand } from './sand';

export const chapter = trips.slice(3, 12).flatMap(t => t.legs);
export const finale = chapter.at(-1)!;
export const index = (l: Flight, code: number) => (l.top + Math.floor(code / 10) - 1) * SIDE + l.left + code % 10 - 1;
export const local = (l: Flight, i: number) => (row(i) - l.top + 1) * 10 + col(i) - l.left + 1;

export function play(game: Journey, a: number, b: number, fast = false) {
  assert.ok(game.playable && game.canSuggest);
  assert.ok(game.trySwap(a, b, fast ? 1 : 0), game.level.name + ' ' + a + '↔' + b);
  for (let i = 0; game.swap && i < HZ; i++) game.step();
  assert.ok(!game.swap);
}

export function wait(game: Journey) {
  for (let i = 0; i < HZ * 9 && !game.outcome && !game.sand.settled; i++) game.step();
  assert.ok(game.outcome || game.sand.settled);
}

export function through(game: Journey, ...pairs: number[][]) {
  for (const [a, b] of pairs) {
    play(game, index(game.level, a), index(game.level, b));
    wait(game);
  }
  return game;
}

// 从实际粒子状态沿所有三连递归。即便绣片相同，换手顺序不同也重新跑整条砂路。
// 先跑到第一粒越界，再核对提示的终点、最短距离和每一处分支。
export function explore(l: Flight) {
  const terminal: Move[][] = [];
  const volume = new Sand(l).grains.length;
  let dry = 0, mean = 0;
  const distribution = new Map<number, number>();
  function visit(board: Board, sand: Sand, path: Move[], probability: number): number {
    assert.equal(sand.grains.length, volume);
    const hint = advise(l, board);
    assert.equal(hint.connected, sand.escaped > 0, l.name);
    if (sand.escaped) {
      assert.equal(hint.next, undefined);
      assert.equal(hint.length, 0);
      terminal.push(path);
      mean += probability * path.length;
      distribution.set(path.length, probability + (distribution.get(path.length) ?? 0));
      for (let t = 0; t < HZ / 2; t++) sand.step();
      assert.ok(sand.escaped >= 20, '要有一股砂流，不能靠个别散粒');
      for (const g of sand.grains) if (g.escaped) {
        assert.ok(g.y >= HEIGHT && sand.slots.some(s => s.open && s.left <= g.x && g.x < s.right));
      }
      return 0;
    }
    const choices = moves(board);
    assert.ok(choices.length && hint.next, l.name + ' 砂稳后无解 ' + board);
    assert.equal(choices.length, hint.choices.length);
    let best = Infinity, proposed = Infinity;
    for (const m of choices) {
      assert.ok(validateBoard(m.after));
      assert.equal(move(board, m.b, m.a)?.after, m.after);
      const next = sand.copy();
      next.setBoard(m.after);
      const preview = next.preview(m.cleared);
      let ticks = 0, wet = false;
      while (!next.escaped && !next.settled && ticks < 9 * HZ) {
        next.step();
        ticks++;
        wet ||= m.cleared.some(i => next.containsSand(i));
        for (const [k, count] of next.wheels.entries()) if (count === 1) {
          const w = l.winches[k];
          const x = cupEdge(l, w.scoop), y = cupCenter(w);
          assert.ok(next.grains.some(g => !g.escaped && g.x >= x && g.x < x + CUP &&
            g.y >= y - CUP && g.y < y + CUP), '只有砂真正打中布斗才可开门');
        }
      }
      assert.ok(ticks < 9 * HZ);
      assert.deepEqual(preview, { ticks, wet, leaving: next.escaped > 0 });
      if (!wet) {
        dry++;
        assert.ok(l.route?.prepare && !next.escaped);
        assert.ok(m.cleared.every(i => row(i) > l.top));
      }
      const distance = 1 + visit(m.after, next, [...path, m], probability / choices.length);
      best = Math.min(best, distance);
      if (m.after === hint.next.after) proposed = distance;
    }
    assert.equal(best, hint.length);
    assert.equal(proposed, best);
    return best;
  }
  const shortest = visit(l.board, new Sand(l), [], 1);
  return { terminal, shortest, dry, mean, direct: distribution.get(shortest)! };
}

// 逐条走真实输入与动画。最早可操作即反推，和等全盘停稳后正推要得到同一份粒子状态。
export function replay(start: number, end: number) {
  test(`路线 ${start + 1}–${end} 连续快滑、交替停顿、慢点都能接上下一手。第十二关只有预备齐全才演出双轮连动`, () => {
    let relays = 0, classic = 0;
    for (const l of chapter.slice(start, end)) {
      const { terminal } = explore(l);
      for (const path of terminal) {
        let reference: Journey | undefined;
        for (const pace of ['slow', 'rush', 'mixed']) {
          const sounds: Cue[] = [];
          let axle = 0;
          const g: Journey = new Journey(l, { cue: s => {
            sounds.push(s);
            if (s === 'wheel' || s === 'secondWheel') axle = g.age;
            if (s === 'open') assert.ok((g.age - axle) * HZ >= OPEN_TICK - 2.01);
          } }, Math.max(0, path.length - (l.wind ?? path.length)));
          for (const [j, m] of path.entries()) {
            const reverse = pace === 'rush' || (pace === 'mixed' && j % 2 === 0);
            play(g, reverse ? m.b : m.a, reverse ? m.a : m.b, reverse);
            assert.equal(g.board, m.after);
            assert.equal(g.turns, j + 1);
            assert.equal(g.leaving, j === path.length - 1);
            if (pace === 'slow') wait(g);
            else if (pace === 'mixed') for (let n = 0; n < (j * 47) % 83 && !g.outcome; n++) g.step();
          }
          assert.ok(!g.canUndo && !g.playable && !g.canSuggest);
          wait(g);
          assert.equal(g.outcome, 'flying');
          assert.ok(g.sand.escaped > 0);
          assert.equal(g.finishAge, 0);
          assert.equal(sounds.filter(s => s === 'flying').length, 1);
          assert.equal(sounds.filter(s => s === 'open').length, g.sand.wheels.filter(t => t === OPEN_TICK).length);
          if (reference) {
            assert.deepEqual(g.arrival, reference.arrival);
            assert.deepEqual(g.sand.wheels, reference.sand.wheels);
            assert.deepEqual(g.sand.grains, reference.sand.grains);
          } else reference = g;
        }
        if (l === finale) {
          assert.equal(reference!.relay, local(l, path.at(-1)!.a) === 22);
          if (reference!.relay) relays++;
          else classic++;
        }
      }
    }
    assert.deepEqual([relays, classic], end === chapter.length ? [30, 60] : [0, 0]);
  });
}
