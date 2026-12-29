import { readFileSync } from 'node:fs';
import { chapters, compileLeg, trips, type Flight } from '../src/game/classic';
import { items } from '../src/game/items';
import type { LegSpec } from '../src/game/spec';
import { decisions, expedition, strategies, streak } from './difficulty';
import { cellNumber, inspectDraft } from './wet-run';

const args = process.argv.slice(2);
const flag = (s: string) => args.find(t => t.startsWith('--' + s + '='))?.split('=').slice(1).join('=');
const offset = Number(flag('offset') ?? 0);
const pct = (v: number) => v > 0 && v < .0001 ? '<0.01%' : (100 * v).toFixed(v > 0 && v < .01 ? 2 : 1) + '%';
const names = { random: '随机', largest: '消得多', downhill: '看砂路', mix: '混合', precise: '熟练',
  lookahead: '预看两手', charm: '追绣扣' };
const labels = strategies.map(k => names[k]);
const percentages = (rates: Record<typeof strategies[number], number>) => strategies.map(k => pct(rates[k]));
if (args.some(s => !/^--(json|markdown|trial=.+|offset=[+-]?\d+)$/.test(s)) || !Number.isSafeInteger(offset) || Math.abs(offset) > 10) {
  throw new Error('用法 pnpm --filter plush-isle balance:classic [--markdown | --json] [--offset=-1] [--trial=试盘.json]');
}

function scenario(l: Flight) {
  return l.wind && offset ? { ...l, wind: Math.max(l.wind + offset, 1) } : l;
}

/** 从单份编排数据试盘，修改风羽预算并不改变棋盘。非法分支和物理差异应直接报错。 */
function trial(path: string) {
  const spec: LegSpec = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
  const l = scenario(compileLeg(spec));
  const { stats: s, actual, error } = inspectDraft(l);
  const openings = s.first.map(({ move, cost }) => ({
    from: cellNumber(l, move.a), to: cellNumber(l, move.b), cost,
    cleared: move.cleared.map(i => cellNumber(l, i)),
    tools: move.fired?.filter(f => f.extra.length).map(f => items[f.item].name) ?? [],
  }));
  const limits = Array.from({ length: s.longest - s.shortest + 1 }, (_, i) => {
    const n = s.shortest + i;
    return { wind: n, decisions: decisions(l, n), ...s.pass(n) };
  });
  console.log(JSON.stringify({ shortest: s.shortest, longest: s.longest, wind: l.wind ?? null, error,
    playable: !l.wind || s.shortest <= l.wind, first: openings, limits, actual }, null, 2));
  if (error) process.exitCode = 1;
}

function campaign() {
  const results = trips.map(t => {
    const levels = t.legs.map(scenario);
    const s = expedition(levels);
    const parts = s.parts.map((p, i) => ({
      shortest: p.shortest, longest: p.longest, wind: levels[i].wind ?? null,
      first: p.first.length, decisions: p.decisions, paths: p.paths, distinct: p.distinct, chains: p.chains,
      tools: levels[i].pins.map(p => p.item), distribution: p.distribution,
    }));
    return { n: t.index + 1, id: t.spec.id, chapter: t.chapter.id, name: t.spec.name, parts,
      shortest: s.shortest, longest: s.longest, typical: s.typical, decisions: s.decisions,
      pass: s.normal, demo: s.demo, withinThree: s.withinThree,
      shortcut: s.gold, retries: s.retries, possible: s.parts.every(p => p.cap >= p.shortest) };
  });
  const rollup = chapters.map(ch => {
    const rows = results.filter(r => r.chapter === ch.id);
    const avg = (fn: (x: typeof rows[number]) => number) => rows.reduce((n, x) => n + fn(x), 0) / rows.length;
    return { chapter: ch.title, levels: rows[0].n + '–' + rows.at(-1)!.n, legs: rows.flatMap(r => r.parts).length,
      best: avg(r => r.shortest), random: avg(r => r.pass.random), largest: avg(r => r.pass.largest),
      decisions: avg(r => r.decisions), lookahead: avg(r => r.pass.lookahead), charm: avg(r => r.pass.charm),
      downhill: avg(r => r.pass.downhill), mix: avg(r => r.pass.mix), precise: avg(r => r.pass.precise),
      withinThree: { mix: avg(r => r.withinThree.mix), precise: avg(r => r.withinThree.precise) },
      shortcut: avg(r => r.shortcut.random), retries: avg(r => r.retries.mix),
      impossible: rows.filter(r => !r.possible).map(r => r.n) };
  });
  const limited = results.filter(r => r.parts.some(p => p.wind !== null));
  // 开局不重试与单关平均首过衡量的是两件事。保留演示首手的对照，防止只调松紧不调路线。
  const runs = [5, 6, 9, 10, 12, 24].filter(n => n <= results.length).map(n => {
    const rows = results.slice(0, n);
    return { through: n, pass: streak(rows.map(r => r.pass)), demo: streak(rows.map(r => r.demo)),
      withinThree: streak(rows.map(r => r.withinThree)) };
  });
  const averages = strategies.map(k =>
    limited.reduce((n, x) => n + x.pass[k], 0) / Math.max(1, limited.length));
  if (args.includes('--json')) {
    console.log(JSON.stringify({ offset, rollup, runs, levels: results }, null, 2));
    return;
  }
  const table = (header: string[], rows: (string | number)[][]) => {
    const print = (r: (string | number)[]) => console.log('| ' + r.join(' | ') + ' |');
    print(header);
    print(header.map(() => '---'));
    rows.forEach(print);
    console.log();
  };
  console.log('# 绒绒岛固定盘难度实测\n');
  console.log('用 `pnpm --filter plush-isle balance:classic --markdown` 读取固定盘存档，穷举每段的全部合法交换。每段风羽调整量为 ' + offset +
    '，最低保留一羽。教学关不限手数。\n');
  console.log('## 从第一关开始，中途一次都没重试的概率\n');
  console.log('按关卡顺序累乘首过概率。每组第一行让策略独立选路，第二行照着新机关的示范走第一手，之后仍由原策略选择。两种情况均不点灯、不撤回、不借风。这些数是穷举结果，无法代替真人试玩。\n');
  table(['通过关号', '首手', ...labels], runs.flatMap(r => [
    [r.through, '自主', ...percentages(r.pass)], [r.through, '跟示范', ...percentages(r.demo)],
  ]));
  console.log('## 选错后重试当前段\n');
  console.log('只用原配风羽，不撤回、不求助，每段最多尝试三次。每次仍按同一策略独立选择，不计记住岔路的收益。单段首过概率为 `p` 时，三次内到站概率为 `1 − (1 − p)³`，已过段落保留。下表是从第一关连续玩到目标关的累计概率。\n');
  table(['通过关号', '混合一次', '混合每段至多三次', '熟练一次', '熟练每段至多三次'],
    runs.map(r => [r.through, pct(r.pass.mix), pct(r.withinThree.mix), pct(r.pass.precise), pct(r.withinThree.precise)]));
  console.log('## 各章首轮通过概率\n');
  console.log('每关从第一段开始，全程不借风、不撤回、不开提示，各段一次通过才记成功。章表对本章各关等权平均。结果只描述规则下的策略差别，真人表现还需试玩。\n');
  table(['章节', '关号', '段数', '平均最短手数', '平均关键选择', ...labels, '随机走最短', '混合借风重试次数'],
    rollup.map(r => [r.chapter, r.levels, r.legs, r.best.toFixed(2), r.impossible.length ? '—' : r.decisions.toFixed(2),
      ...percentages(r), pct(r.shortcut), r.retries.toFixed(2)]));
  if (limited.length) {
    console.log('以下一行只计算有风羽限制的 ' + limited.length + ' 关，按关卡等权平均。\n');
    table(['每段调整', ...labels], [[offset, ...averages.map(pct)]]);
  }
  const broken = rollup.flatMap(r => r.impossible);
  console.log(broken.length ? '**原配风羽不足**\n\n' + broken.join('、') + '\n' : '当前预算下每段至少有一条可直接通过的路线。\n');
  console.log('## 指标怎么读\n');
  console.log('- **随机**在当前合法交换中等概率选择。反向交换记同一手，分支按逐手概率累加。');
  console.log('- **消得多**优先总消除格数，包含连锁。**看砂路**优先出口，再按新接通的最深一行、接通的轮斗数和本手见砂格数打分。两者同分均分。');
  console.log('- **预看两手**能直接出砂就优先出砂，否则比较下一手能达到的最高砂路评分，再看本手评分。**追绣扣**先比连动额外带走的格数，再比总消除数。');
  console.log('- **关键选择**是原配风羽内通关至少要遇到的岔路次数。只有存在走错一步就来不及的合法交换才算一次。只改变消除顺序的等价路线不算。');
  console.log('- **混合**每手有 55% 的概率选择最短分支，余下 45% 随机。**熟练**把比例改为 80% 和 20%。两者用于比较选路质量，不模拟具体玩家。');
  console.log('- **随机走最短**只看是否走出最短路线，教学关给星规则宽于此。**借风重试次数**按失手后仅重试当前段并增加一羽计算，可重复借风。');
  console.log('- 各段通过率相乘得到整关概率。段内每级预算的失败概率连乘再累加，得到该段的期望重试次数。段间重试次数相加。将 `--offset=-1` 或 `--offset=1` 传入命令即可比较紧一羽、松一羽。\n');
  console.log('## 逐关对照\n');
  console.log('斜线分隔同一关的各段。首手数指开局有多少对可交换成线的相邻绣片。手数区间会计入超出原配风羽的走法。\n');
  table(['关', '关名', '首手数', '总手数', '风羽', '关键选择', ...labels, '混合借风重试'],
    results.map(r => [r.n, r.name, r.parts.map(x => x.first).join('/'), r.shortest + '–' + r.longest,
      r.parts.map(x => x.wind ?? '不限').join('/'), r.possible ? r.decisions : '—',
      ...percentages(r.pass), r.retries.mix.toFixed(2)]));
}
const candidate = flag('trial');
if (candidate) trial(candidate);
else campaign();
