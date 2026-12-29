import { strict as assert } from 'node:assert';
import test from 'node:test';
import { col, move, moves, row, SIDE, validateBoard, type Board, type Move } from './board';
import { Journey, type Cue } from './flight';
import { CUP, cupCenter, cupEdge, GRAIN, OPEN_TICK } from './hardware';
import { advise } from './hint';
import { flights, trips, type Flight } from './classic';
import { HEIGHT, HZ, Sand } from './sand';

const chapter = trips.slice(3, 12).flatMap(t => t.legs);
const finale = chapter.at(-1)!;
const index = (l: Flight, code: number) => (l.top + Math.floor(code / 10) - 1) * SIDE + l.left + code % 10 - 1;
const local = (l: Flight, i: number) => (row(i) - l.top + 1) * 10 + col(i) - l.left + 1;

function play(game: Journey, a: number, b: number, fast = false) {
  assert.ok(game.playable && game.canSuggest);
  assert.ok(game.trySwap(a, b, fast ? 1 : 0), game.level.name + ' ' + a + '↔' + b);
  for (let i = 0; game.swap && i < HZ; i++) game.step();
  assert.ok(!game.swap);
}

function wait(game: Journey) {
  for (let i = 0; i < HZ * 9 && !game.outcome && !game.sand.settled; i++) game.step();
  assert.ok(game.outcome || game.sand.settled);
}

function through(game: Journey, ...pairs: number[][]) {
  for (const [a, b] of pairs) {
    play(game, index(game.level, a), index(game.level, b));
    wait(game);
  }
  return game;
}

// 从实际粒子状态沿所有三连递归。即便绣片相同，换手顺序不同也重新跑整条砂路。
// 先跑到第一粒越界，再核对提示的终点、最短距离和每一处分支。
function explore(l: Flight) {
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

test('第 4–12 关的 11 段、347 条走法均可持续出砂。只允许最后三关预开下游', () => {
  const rows = chapter.map(l => {
    const { terminal, shortest, dry } = explore(l);
    return [terminal.length, shortest, Math.max(...terminal.map(p => p.length)), dry];
  });
  assert.deepEqual(rows, [
    [12, 2, 4, 0], [6, 2, 3, 0], [10, 3, 5, 0],
    [6, 3, 4, 0], [31, 4, 5, 0], [12, 3, 4, 0],
    [15, 3, 4, 15], [60, 4, 5, 67], [92, 3, 5, 67],
    [13, 3, 4, 10], [90, 6, 6, 89],
  ]);
});

test('浅兜和初见木轮各有一半机会走近路。第 4、6、11 关随便消平均比近路多花一手以上', () => {
  for (const n of [4, 6, 11]) {
    const { mean, shortest, direct } = explore(flights[n - 1]);
    assert.ok(mean - shortest > 1 && direct > 0 && direct < .3);
  }
  for (const n of [5, 7]) assert.equal(explore(flights[n - 1]).direct, .5);
});

// 逐条走真实输入与动画。最早可操作即反推，和等全盘停稳后正推要得到同一份粒子状态。
test('连续快滑、交替停顿、慢点都能接上下一手。第十二关只有预备齐全才演出双轮连动', () => {
  let relays = 0, classic = 0;
  for (const l of chapter) {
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
  assert.deepEqual([relays, classic], [30, 60]);
});

test('两侧任开一侧，先垫高浅兜再翻过矮边', () => {
  const l = flights[4];
  for (const m of moves(l.board)) {
    const sand = new Sand(l);
    sand.setBoard(m.after);
    const left = local(l, m.a) === 31;
    const pocket = index(l, left ? 31 : 35), center = index(l, left ? 32 : 34);
    assert.ok(!sand.containsSand(center));
    let first = 0, overflow = 0;
    for (let t = 1; !sand.settled && t < 300; t++) {
      sand.step();
      if (sand.containsSand(pocket)) first ||= t;
      if (sand.containsSand(center)) overflow ||= t;
    }
    assert.ok(first > 0 && overflow > first);
    assert.ok(sand.grains.some(g => g.star && Math.floor(g.x / GRAIN) === col(center) &&
      g.y >= (l.top + 3) * GRAIN));
    assert.ok(sand.grains.filter(g => Math.abs(Math.floor(g.x / GRAIN) - col(index(l, 33))) <= 1 &&
      g.y >= (l.top + 3) * GRAIN).length >= 50);
  }
});

test('第六关两手都能消三枚且都进砂。只有左边赶得上最后一羽，另一边可以重试或借风通过', () => {
  const l = flights[5];
  const short = through(new Journey(l), [21, 22]);
  const detour = through(new Journey(l), [34, 33]);
  for (const g of [short, detour]) {
    assert.equal(g.last!.cells.length, 3);
    assert.ok(!g.last!.dry && g.remaining === 2);
  }
  assert.deepEqual([short.advice.length, detour.advice.length], [2, 3]);
  assert.equal(through(short, [51, 41], [54, 53]).outcome, 'flying');
  assert.ok(through(detour, [21, 22], [51, 41]).docked);
  assert.equal(through(new Journey(l, {}, 1), [34, 33], [21, 22], [51, 41], [54, 53]).outcome, 'flying');
});

test('第八关先开左路，砂压着活结仍可换右下角。反过来开门则一直敞着', () => {
  const l = flights[7];
  const main = [[32, 33], [32, 31], [43, 42]];
  const left = through(new Journey(l), ...main);
  assert.ok(left.sand.containsSand(l.winches[0].gate));
  assert.equal(left.sand.wheels[0], 0);
  assert.ok(left.playable && !left.leaving && left.sand.escaped === 0);
  assert.equal(through(left, [54, 44]).outcome, 'flying');
  const right = through(new Journey(l), [54, 44]);
  assert.equal(right.sand.wheels[0], OPEN_TICK);
  const when = right.opened[0];
  assert.equal(through(right, ...main).outcome, 'flying');
  assert.equal(right.opened[0], when);
});

test('第九关先蓄砂或先转轮都能赶上。第十关先开下摆时直到上游接通才获救', () => {
  const l = flights[8];
  const fast = through(new Journey(l), [12, 22], [12, 11]);
  const pocket = through(new Journey(l), [54, 53]);
  assert.equal(fast.sand.wheels[0], OPEN_TICK);
  assert.ok(pocket.sand.containsSand(l.winches[0].gate) && !pocket.sand.wheels[0]);
  assert.equal(through(fast, [54, 53]).outcome, 'flying');
  assert.equal(through(pocket, [12, 22], [12, 11]).outcome, 'flying');
  assert.ok(through(new Journey(l), [25, 24], [12, 22], [12, 11]).docked);
  const empty = through(new Journey(flights[9]), [33, 43]);
  assert.ok(empty.last?.dry && empty.playable && !empty.outcome);
  assert.ok(empty.sand.slots.some(s => s.open));
  assert.equal(through(empty, [15, 25], [35, 34]).outcome, 'flying');
});

test('第十二关拆上游只开一扇门。卷线中撤回下一手，粒子、轮子和开门时点一同恢复', () => {
  const l = finale;
  const g = through(new Journey(l), [15, 25]);
  play(g, index(l, 22), index(l, 23));
  for (let t = 0; t < HZ && !g.sand.wheels[0]; t++) g.step();
  assert.equal(g.sand.wheels[0], 1);
  const before = g.sand.copy();
  play(g, index(l, 32), index(l, 42), true);
  g.undo();
  assert.deepEqual(g.sand.wheels, [1, 0]);
  assert.deepEqual(g.sand.grains, before.grains);
  assert.deepEqual(g.opened, [-Infinity, -Infinity]);
  wait(g);
  assert.deepEqual(g.sand.wheels, [OPEN_TICK, 0]);
  assert.ok(g.playable && !g.outcome);
  g.undo();
  assert.deepEqual(g.sand.wheels, [0, 0]);
  assert.equal(g.turns, 1);
  through(g, [32, 42], [43, 44], [54, 64], [62, 63], [22, 23]);
  assert.ok(g.outcome && g.relay && g.opened[1] > g.opened[0]);
});

test('停顿只轻提灯泡。主动求助时，下一手顺着刚开的下游', () => {
  const g = through(new Journey(finale), [54, 64]);
  g.interrupt();
  for (let n = 0; n < HZ * 4; n++) g.step();
  assert.equal(g.help, undefined);
  assert.ok(!g.nudge);
  for (let n = 0; n < HZ * 7; n++) g.step();
  assert.ok(g.nudge && !g.help);
  g.suggest();
  const m = g.advice.next!;
  assert.ok(g.manualHint && g.guideAge >= 0);
  assert.deepEqual([local(g.level, m.a), local(g.level, m.b)], [62, 63]);
  assert.equal(g.turns, 1);
  const mid = through(new Journey(g.level), [32, 42]);
  assert.deepEqual(mid.advice.next!.cleared.map(i => local(mid.level, i)), [41, 42, 43]);
  const top = through(new Journey(g.level), [15, 25]);
  assert.deepEqual(top.advice.next!.cleared.map(i => local(top.level, i)), [23, 24, 25]);
});
