import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { compileCampaign } from '../../src/game/compile';
import { SIDE } from '../../src/game/board';
import { editorCode } from '../../src/game/pocket';
import type { ChapterSpec } from '../../src/game/spec';
import { chance, chart, distance, exitRoutes, graph, profiles, usableExits, type Graph, type Profile } from './graph';
import { forecast } from './pressure';
import { compilePolicy, simulate } from './sim';

const relative = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const json = (path: string) => JSON.parse(readFileSync(relative(path), 'utf8'));
const cli = process.argv.slice(2);
const option = (name: string) => cli.find(s => s.startsWith('--' + name + '='))?.split('=').at(-1);
const save = cli.includes('--write');
const sampleSize = Number(option('runs') ?? 20000);
const baseSeed = Number(option('seed') ?? 26122608);
assert.ok(Number.isSafeInteger(sampleSize) && sampleSize > 0 && sampleSize <= 10000000, '每组抽样必须为 1 到 10000000 的整数');
assert.ok(Number.isInteger(baseSeed) && baseSeed > 0 && baseSeed <= 0xffffffff, '种子必须为正的 32 位整数');
const catalog: ChapterSpec[] = json('../../src/data/campaign.json');
const trips = compileCampaign(catalog);
const tables: Record<string, string[]> = {};
const labels: Record<Profile, string> = { random: '随机', casual: '看目标', planner: '预看' };
const num = (p: number) => Math.round(p * 1000000) / 1000000;
const pct = (p: number) => (p && p < .0001 ? '<0.01' : (100 * p).toFixed(1)) + '%';

function path(g: Graph, table: number[][]) {
  let i = 0;
  const moves = [];
  while (i >= 0) {
    const [, id, next] = table[i], a = id >> 1;
    const b = a + (id % 2 ? SIDE : 1);
    moves.push([editorCode(g.level, a), editorCode(g.level, b)]);
    i = next;
    assert.ok(moves.length <= g.cap, '路线不能成环');
  }
  return moves;
}

function campaign() {
  return trips.map(t => {
    const label = (t.index + 1) + ' ' + t.spec.name;
    const graphs = t.legs.map(l => {
      if (!l.pocket) throw Error(label + ' 仍是旧盘');
      const g = graph(l);
      assert.equal(g.stuck, 0, label + ' 有剩余风羽却无合法交换');
      assert.ok(g.list[0].min <= (l.wind ?? g.cap), label + ' 原配风羽无解');
      return g;
    });
    const charts = graphs.map(g => chart(g, true));
    tables[t.spec.id] = charts.map(c => JSON.stringify(c));
    const legs = graphs.map((g, j) => {
      const { level: l, list } = g, wind = l.wind ?? g.cap;
      const base = list[0].edges;
      const optimal = base.filter(e => 1 + distance(list, e.next) === list[0].min).length;
      const safe = base.filter(e => distance(list, e.next) < wind).length;
      const casual = forecast(g, 'casual');
      const paths = exitRoutes(g);
      const exits = l.mouths.map(x => {
        const column = x - l.left + 1;
        const route = paths.get(x);
        assert.ok(route?.length, label + ' 第 ' + (j+1) + ' 段标记的第 ' + column + ' 列无可行路线');
        return { column, min: route.length };
      });
      assert.ok(usableExits(g), label + ' 分流关的两侧必须各自能单独打通');
      assert.equal(safe, base.length, label + ' 一手即失去胜机');
      if (t.index < 3) assert.ok(!g.shuffles && !list.some(n => !Number.isFinite(n.min)), label + ' 教学需全路线能过');
      const moves = path(g, charts[j]);
      assert.equal(moves.length, list[0].min);
      return {
        width: l.width, height: l.height, flow: l.pocket!.flow, wind: l.wind ?? 0,
        exits, min: list[0].min, options: base.length, safe, optimal, moves,
        states: list.length, edges: g.transitions, stuck: g.stuck, regroup: g.shuffles, hints: charts[j].length,
        early: num(casual.early), turns: num(casual.spent),
        loss: l.wind ? casual.loss.map(num) : [],
        rates: profiles.map(skill => num(chance(g, skill))),
        borrowed: num(l.wind ? chance(g, 'casual', l.wind + 1) : 1),
      };
    });
    const play = (skill: Profile, slot: number, demo = false, extra = 0) => {
      const policies = graphs.map(g => compilePolicy(g, skill));
      const seed = (baseSeed + 789221 * (t.index + 1) + slot * 1717927) >>> 0;
      const result = simulate(policies, sampleSize, seed || 1, demo, extra);
      let exact = 1, retries = 0;
      for (const g of graphs) {
        const wind = g.level.wind ? g.level.wind + extra : g.cap;
        const p = forecast(g, skill, demo, wind).win;
        exact *= p;
        if (p) retries += (1 - p) / p;
        if (!demo && Math.abs(chance(g, skill, wind) - p) > 1e-9) throw Error(label + ' 正反推导不一致');
      }
      const tol = 6 * Math.sqrt(exact * (1 - exact) / sampleSize) + 4 / sampleSize;
      assert.ok(Math.abs(exact - result.rate) <= tol, label + ' 抽样与精确结果偏差过大');
      return { ...result, ci: result.ci.map(num), exact: num(exact), retries: num(retries) };
    };
    const models = {
      random: play('random', 0), casual: play('casual', 1), planner: play('planner', 2),
      demo: play('casual', 3, true), reserve: play('casual', 4, false, 1),
    };
    if (t.index >= 3) {
      assert.ok(models.random.exact < .99, label + ' 无路线差别');
      assert.ok(models.casual.exact > 0 && models.planner.exact > 0);
    }
    return {
      id: t.spec.id, number: t.index + 1, name: t.spec.name, chapter: t.chapter.title,
      min: legs.reduce((n, l) => n + l.min, 0), legs, models,
    };
  });
}

const data = campaign();
const legs = data.flatMap(t => t.legs);
const stats = data.flatMap(t => Object.values(t.models));
const milestones = [5, 8, 10, 12, 20, 22, 24, 36, 48, 60].map(stop => {
  const streak = (id: Profile | 'demo') => data.slice(0, stop).reduce((p, t) => p * t.models[id].exact, 1);
  return { stop, random: streak('random'), casual: streak('casual'), planner: streak('planner'), demo: streak('demo') };
});
const total = {
  baseSeed, sampleSize, attempts: stats.reduce((n, m) => n + m.runs, 0),
  turns: stats.reduce((n, m) => n + m.steps, 0), wins: stats.reduce((n, m) => n + m.wins, 0),
  levels: data.length, legs: legs.length, states: legs.reduce((n, l) => n + l.states, 0),
  edges: legs.reduce((n, l) => n + l.edges, 0), stuck: legs.reduce((n, l) => n + l.stuck, 0),
  exits: legs.reduce((sum,l) => sum+l.exits.length,0),
  largest: Math.max(...legs.map(l => l.width * l.height)), full: legs.filter(l => l.width === 8).length,
  hints: legs.reduce((n, l) => n + l.hints, 0),
};
const report = { total, milestones, data };
if (option('output')) writeFileSync(option('output')!, JSON.stringify(report));
console.log(total);
console.table(milestones.slice(0, 7));

if (save || cli.includes('--verify')) {
  assert.equal(data.length, 60);
  assert.equal(legs.length, 110);
  assert.ok(total.attempts >= 1000000);
  const check = (k: number) => milestones.find(m => m.stop === k)!;
  assert.ok(check(10).casual < .13 && check(24).casual < .001);
  assert.ok(check(10).planner < .45 && check(24).planner < .1);
  // 全关允许有起伏，章节均值须逐渐提高路线要求。单段重试也要留出容错。
  let previous = { min: 0, rate: 2 };
  for (const { title } of catalog) {
    const series = data.filter(t => t.chapter === title);
    const min = series.reduce((n,t) => n + t.min, 0) / series.length;
    const rate = series.reduce((n,t) => n + t.models.casual.exact, 0) / series.length;
    assert.ok(min > previous.min && rate < previous.rate, title + ' 最短手数或首过率偏离章节曲线');
    previous = { min, rate };
  }
  for (const l of legs) {
    assert.ok(l.early <= .25, '仍有三羽或更多时被迫重试的比例过高');
    assert.ok(l.rates[1] >= .42 && l.rates[2] >= .65, '单段通过率过低');
  }
  for (const t of data.slice(3)) {
    const { random, casual, planner } = t.models;
    assert.ok(random.exact < casual.exact && planner.exact > casual.exact, t.name + ' 缺少策略优势');
    assert.ok(casual.exact >= .19 && casual.exact <= .94, t.name + ' 首过率超界');
  }
}
if (save) {
  writeFileSync(relative('../../../../../docs/games/plush-isle/01/routes.json'), JSON.stringify(tables, null, 1) + '\n');
  writeFileSync(relative('./report.json'), JSON.stringify(report) + '\n');
} else {
  assert.deepEqual(tables, json('../../../../../docs/games/plush-isle/01/routes.json'), '关卡与提示不同步，请重建');
  if (cli.includes('--verify') && !option('seed') && !option('runs')) {
    assert.deepEqual(report, json('./report.json'), '试盘室统计已过期，请重建');
  }
}
if (cli.includes('--table')) {
  for (const t of data) console.log(t.number, t.name, t.min, t.legs.map(l => l.wind || '∞').join('/'),
    profiles.map(p => labels[p] + pct(t.models[p].exact)).join(' '),
    '过早', pct(t.models.casual.earlyRisk / sampleSize));
}
