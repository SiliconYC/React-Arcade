import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { trips } from '../../src/game/levels';
import { graph, WIN, type Profile } from './graph';
import { compilePolicy, type Policy } from './sim';
import { forecast } from './pressure';

type Player = Exclude<Profile, 'random'>;
const size = 300000;
const base = 2026122611;
const milestones = [3, 5, 8, 10, 12, 20, 22, 24, 36, 48, 60];
const num = (x: number) => Number(x.toFixed(7));

/** 每个索引是一名独立的模拟玩家。重试只从本段重新出发，不会重新抽前一段的输赢。 */
function cohort(skill: Player, extra: 0 | 1, seed: number) {
  const fails = new Uint16Array(size);
  const worst = new Uint16Array(size);
  const checkpoints: ReturnType<typeof snapshot>[] = [];
  const detail: { stage: string; attempts: number; firstWin: number; repeatWin: number;
    retries: number; several: number; expected: number }[] = [];
  let turns = 0, attempts = 0, average = 0, perfect = 1;
  let state = seed >>> 0;
  function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }

  function snapshot(stop: number) {
    const ordered = fails.slice().sort();
    const percentile = (q: number) => ordered[Math.ceil(size*q)-1];
    const measured = ordered.reduce((a,b) => a+b,0)/size;
    const noLoss = ordered.filter(v=>!v).length/size;
    const variance = ordered.reduce((sum,k)=>sum+(k-measured)**2,0)/size;
    assert.ok(Math.abs(measured-average) < .0002 + 6*Math.sqrt(variance/size), '累计重试均值与几何分布不符');
    assert.ok(Math.abs(noLoss-perfect) < 4/size + 6*Math.sqrt(perfect*(1-perfect)/size), '连续通关率偏离预期');
    return { stop, noLoss: num(noLoss), exact: num(perfect), average: num(measured), expected: num(average),
      p50: percentile(.50), p90: percentile(.90), p95: percentile(.95),
      lostThreeInRow: num(worst.filter(v=>v>=3).length/size) };
  }

  function segment(l: Policy, stage: string, first: number, repeat: number) {
    assert.ok(first>0 && repeat>0);
    const count = attempts;
    let firstWin = 0, several = 0;
    for (let user = 0; user<size; user++) {
      let retries = 0;
      for (;;) {
        attempts++;
        let i = 0, spent = 0;
        const limit = l.wind ? l.wind + (retries ? extra : 0) : 121;
        while (i>=0 && l.least[i]<=limit-spent) {
          const p = random();
          let edge = l.offsets[i];
          while (p>=l.cdf[edge]) edge++;
          i = l.to[edge];
          spent++;
        }
        turns += spent;
        if (i===WIN) break;
        if (++retries > 500) throw Error(stage + ' 连续失手过多，请检查路线和抽样');
      }
      if (!retries) firstWin++;
      if (retries>=3) several++;
      fails[user]+=retries;
      worst[user] = Math.max(worst[user],retries);
    }
    const expected = (1-first)/repeat;
    const actual = (attempts-count-size)/size;
    average += expected;
    perfect *= first;
    detail.push({stage, attempts: attempts-count, firstWin: num(firstWin/size),
      repeatWin: num(repeat), retries: num(actual), several: num(several/size), expected: num(expected) });
    // 按失败之后是否加一羽分别求重试次数的方差。没有二次加羽。
    const variance = (1-first)*(2-repeat)/(repeat*repeat)-expected*expected;
    assert.ok(Math.abs(actual-expected) <= 4/size + 6*Math.sqrt(Math.max(0,variance)/size), stage+' 重试均值超界');
  }
  return { skill, extra, segment,
    finish: (stop: number) => { if (milestones.includes(stop)) checkpoints.push(snapshot(stop)); },
    result: () => ({ skill, extra, seed, journeys: size, attempts, turns, checkpoints, detail }) };
}

const groups = [
  cohort('casual', 0, base), cohort('casual', 1, base+1),
  cohort('planner', 0, base+2), cohort('planner', 1, base+3),
];
const report = JSON.parse(readFileSync(new URL('report.json',import.meta.url),'utf8'));
for (const t of trips) {
  for (const [i,l] of t.legs.entries()) {
    const g = graph(l);
    const id = (t.index+1)+'-'+(i+1);
    const r = report.data[t.index].legs[i];
    assert.equal(g.list.length, r.states, id + ' 请重建数表');
    for (const skill of ['casual','planner'] as const) {
      const p = compilePolicy(g, skill);
      const first = forecast(g,skill).win;
      assert.ok(Math.abs(first-r.rates[skill==='casual'?1:2])<.000001);
      const repeat = l.wind ? forecast(g,skill,false,l.wind+1).win : first;
      for (const group of groups) if (group.skill===skill) group.segment(p,id,first,group.extra?repeat:first);
    }
  }
  for (const group of groups) group.finish(t.index+1);
  if (process.argv.includes('--verbose')) console.log('通过', t.index+1);
}
const data = groups.map(group=>group.result());
const total = data.reduce((s,x) => ({ journeys:s.journeys+x.journeys, turns:s.turns+x.turns,
  attempts:s.attempts+x.attempts }), { journeys:0,turns:0,attempts:0 });
console.log(total);
for (const x of data) {
  console.log(x.skill, x.extra, x.checkpoints.at(-1));
  if (process.argv.includes('--table')) console.table(x.checkpoints);
}
if (process.argv.includes('--write')) {
  writeFileSync(new URL('voyages.json',import.meta.url), JSON.stringify({total,data})+'\n');
} else if (process.argv.includes('--verify')) {
  assert.deepEqual({total,data}, JSON.parse(readFileSync(new URL('voyages.json',import.meta.url),'utf8')),
    '连续远航报告已过期，请运行 balance:voyage --write');
}
