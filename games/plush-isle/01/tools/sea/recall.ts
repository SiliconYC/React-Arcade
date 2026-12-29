import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { trips } from '../../src/game/levels';
import { SIDE } from '../../src/game/board';
import { editorCode } from '../../src/game/pocket';
import { graph, probabilities, WIN, type Graph } from './graph';

/**
 * 成对复跑。两人看同一开局，首试使用相同的随机数。第二个人只会避开自己试过、
 * 当场导致重试的那一步。局面或余羽不同就不复用经验。记忆中没有推荐走法或未来输赢。
 */
type Style = 'casual' | 'planner' | 'highest';
const count = 50000;
const checkpoints = new Set([8,10,24,36,48,60]);
type Trace = { path: number[][]; passed: boolean };

function pair(style: Style, seed: number) {
  const n = style === 'highest' ? 1 : count;
  const totals = [new Uint32Array(n), new Uint32Array(n)];
  const ever = [new Uint8Array(n), new Uint8Array(n)];
  const report: { stop: number; keep: boolean; average: number; p50: number; p90: number; triple: number }[] = [];
  const exceptions: { leg: string; trace: Trace[] }[] = [];
  let attempts = 0, turns = 0, skipped = 0, legs = 0;

  function run(g: Graph, leg: string) {
    const limit = g.level.wind ?? g.cap;
    const weights = g.list.map(node => style === 'highest' ?
      node.edges.map(e => e.plan) : probabilities(node,style));
    const trace: Trace[] = [];
    const blocked = new Set<number>();
    const radix = 2 * SIDE * SIDE;
    legs++;
    for (let person=0; person<n; person++) {
      const start = (seed + Math.imul(legs, 20267) + Math.imul(person, 91722833)) >>> 0 || 1;
      blocked.clear();
      let firstWin = false;
      for (let keep=0; keep<2; keep++) {
        // 固定取评分最高者没有随机分量。不记忆时第一次失败后必定重复，故只算记忆版本。
        if (style === 'highest' && !keep) continue;
        let rng = start;
        for (let failures=0; ; failures++) {
          assert.ok(failures <= g.transitions * limit, leg + ' 重试异常');
          attempts++;
          const path: number[][] = [];
          let i = 0, left = limit, mark = -1;
          while (i >= 0 && g.list[i].min <= left) {
            const edges = g.list[i].edges;
            const key = (i * (limit+1) + left) * radix;
            let index = -1;
            const score = weights[i];
            if (style === 'highest') {
              for (let j=0; j<edges.length; j++) {
                if (!blocked.has(key+edges[j].id) && (index < 0 || score[j] > score[index])) index = j;
              }
            } else {
              rng ^= rng << 13;
              rng ^= rng >>> 17;
              rng ^= rng << 5;
              let mass = 1;
              if (blocked.size) for (let j=0; j<edges.length; j++) {
                if (blocked.has(key+edges[j].id)) { mass -= score[j]; skipped++; }
              }
              let roll = (rng >>> 0) / 4294967296 * mass;
              for (let j=0; j<edges.length; j++) {
                if (blocked.size && blocked.has(key+edges[j].id)) continue;
                index = j;
                if ((roll -= score[j]) < 0) break;
              }
            }
            assert.ok(index >= 0, leg + ' 排除已试错的操作后没有候选');
            const edge = edges[index];
            mark = key + edge.id;
            if (style === 'highest') {
              const a = edge.id >> 1;
              path.push([editorCode(g.level,a), editorCode(g.level,a + (edge.id % 2 ? SIDE : 1))]);
            }
            turns++;
            i = edge.next;
            left--;
          }
          if (style === 'highest') trace.push({ path, passed: i === WIN });
          else if (!failures) {
            if (!keep) firstWin = i === WIN;
            else assert.equal(i === WIN, firstWin, leg + ' 两组的首试应完全相同');
          }
          if (i === WIN) {
            totals[keep][person] += failures;
            if (failures >= 3) ever[keep][person] = 1;
            break;
          }
          if (keep) {
            assert.ok(mark >= 0 && !blocked.has(mark));
            blocked.add(mark);
          }
        }
      }
    }
    if (trace.length > 1) exceptions.push({ leg, trace });
  }

  function finish(stop: number) {
    if (!checkpoints.has(stop)) return;
    for (const [j,total] of totals.entries()) {
      if (style === 'highest' && !j) continue;
      const values = total.slice().sort();
      report.push({ stop, keep: !!j, average: total.reduce((a,b) => a+b,0)/n,
        p50: values[Math.ceil(n*.5)-1], p90: values[Math.ceil(n*.9)-1],
        triple: ever[j].reduce((a,b)=>a+b,0)/n });
    }
  }
  return { run, finish, result: () => ({ style, seed, n, legs, turns, attempts, skipped, report, exceptions }) };
}

const pairs = [pair('casual', 170113), pair('planner', 170119), pair('highest', 1)];
for (const t of trips) {
  for (const [j,l] of t.legs.entries()) {
    const g = graph(l);
    assert.equal(g.stuck,0);
    for (const group of pairs) group.run(g, (t.index+1)+'-'+(j+1));
  }
  for (const group of pairs) group.finish(t.index+1);
}
const results = pairs.map(p => p.result());
for (const group of results) {
  console.log(group.style,group.n,group.attempts,group.turns);
  console.table(group.report);
  for (const item of group.exceptions) console.log(item.leg,JSON.stringify(item.trace));
}
const path = process.argv.find(a => a.startsWith('--output='))?.slice(9);
if (path) writeFileSync(path,JSON.stringify(results)+'\n');
