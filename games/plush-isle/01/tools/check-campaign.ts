import assert from 'node:assert/strict';
import type { Move } from '../src/game/board';
import { Journey, type Cue } from '../src/game/flight';
import { trips, type Flight } from '../src/game/classic';
import { HZ } from '../src/game/sand';
import { study } from './difficulty';
import { cellNumber, wetRun } from './wet-run';

const count = { legs: 0, paths: 0, branches: 0, timing: 0, stops: 0, borrowed: 0, chains: 0,
  leastSpill: Infinity, slowest: 0 };
function until(g: Journey, ready: () => boolean) {
  for (let t = 0; t < HZ * 10 && !ready(); t++) g.step();
  assert.ok(ready(), g.level.name + ' 超时');
}
function exchange(g: Journey, m: Move, fast: boolean) {
  assert.ok(g.playable && g.canSuggest && !g.exhausted && !g.outcome && !g.docked);
  if (!fast) until(g, () => g.sand.settled);
  const cost = g.remaining;
  assert.ok(g.trySwap(fast ? m.b : m.a, fast ? m.a : m.b, fast ? 1 : 0));
  until(g, () => !g.swap);
  assert.equal(g.board, m.after);
  assert.equal(g.remaining, cost - 1);
  assert.equal(g.leaving, g.advice.connected);
}

/** 每次从零开局，验证慢点、反向连划和风羽不足。不能根据终局棋盘合并路径，
 * 先开左口和先开右口可能给木轮、粒子速度以及重试时机带来不同影响。 */
function inspect(l: Flight) {
  const cap = l.wind!;
  const stats = study(l);
  assert.ok(stats.shortest <= cap && cap <= stats.longest, l.name + ' 手数不合理');
  assert.equal(stats.fired.size, l.pins.length, l.name + ' 有无法起效的道具');
  const stops = new Set<string>();
  const report = wetRun(l, true, path => {
    const extra = Math.max(0, path.length - cap);
    const cues: Cue[] = [];
    const fast = new Journey(l, { cue: name => cues.push(name) }, extra);
    const slow = new Journey(l, {}, extra);
    for (const [i, m] of path.entries()) {
      exchange(fast, m, true);
      exchange(slow, m, false);
      assert.equal(fast.turns, i + 1);
      assert.equal(fast.leaving, i === path.length - 1);
      assert.deepEqual(fast.sand, slow.sand, l.name + ' 快慢输入不一致');
      count.timing++;
    }
    until(fast, () => !!fast.outcome);
    until(slow, () => !!slow.outcome);
    assert.deepEqual(fast.sand, slow.sand, l.name + ' 到站粒子不一致');
    assert.ok(fast.sand.escaped && !fast.docked && !fast.exhausted && !fast.canSuggest);
    assert.equal(cues.filter(c => c === 'flying').length, 1);
    assert.ok(!cues.includes('dock'));
    assert.deepEqual(fast.arrival, slow.arrival);
    assert.equal(fast.arrival.bonus, extra);
    count.borrowed += +!!extra;
    // 用完原有风羽和每一级借风后都应有可操作的停靠点。相同前缀只重放一次。
    for (let n = cap; n < path.length; n++) {
      const prefix = path.slice(0, n);
      const key = prefix.map(m => cellNumber(l, m.a) + '-' + cellNumber(l, m.b)).join('/');
      if (stops.has(key)) continue;
      stops.add(key);
      const tones: Cue[] = [];
      const dock = new Journey(l, { cue: name => tones.push(name) }, n - cap);
      for (const m of prefix) exchange(dock, m, true);
      assert.ok(dock.exhausted && !dock.playable && !dock.canUndo && !dock.canSuggest && !dock.leaving);
      until(dock, () => dock.dockAge > .5);
      assert.ok(dock.docked && !dock.sand.escaped && !dock.outcome && dock.advice.next);
      assert.equal(tones.filter(c => c === 'dock').length, 1);
      assert.ok(!dock.trySwap(path[n].a, path[n].b));
      assert.equal(dock.turns, n);
    }
  });
  assert.equal(report.paths, stats.paths);
  assert.equal(report.calls, stats.branchesSeen);
  assert.equal(report.wheels, l.winches.length, l.name + ' 木轮未动');
  assert.ok(report.minSpill >= 20, l.name + ' 出砂不足 ' + report.minSpill);
  count.paths += report.paths;
  count.branches += report.calls;
  count.legs++;
  count.chains += stats.chains;
  count.stops += stops.size;
  count.leastSpill = Math.min(count.leastSpill, report.minSpill);
  count.slowest = Math.max(count.slowest, report.maxTicks);
}

for (const t of trips) {
  for (const l of t.legs) if (l.wind) inspect(l);
  if (t.legs.some(l => l.wind))
    console.log(t.index + 1, t.spec.name, '累计', count.legs, '段', count.paths, '条走法', count.stops, '处停靠');
}
console.table([count]);
