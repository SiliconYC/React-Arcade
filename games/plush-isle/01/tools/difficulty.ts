import { type Board, type Move, row } from '../src/game/board';
import { reach } from '../src/game/hardware';
import { advise } from '../src/game/hint';
import { branches } from '../src/game/items';
import type { Flight } from '../src/game/levels';

export const strategies = ['random', 'largest', 'downhill', 'mix', 'precise', 'lookahead', 'charm'] as const;
type Strategy = typeof strategies[number];
type Odds = Record<Strategy, number>;
const each = (fn: (key: Strategy) => number) => Object.fromEntries(strategies.map(k => [k, fn(k)])) as Odds;

/** 除混合和熟练策略外，不读完整解的手数。mix / precise 引入一部分最短路线选择，
 * 是确定的对照组，不能解释为真人首通率。平手按合法交换数均分，不按终局均分。 */
function downhill(l: Flight, m: Move) {
  const soaked = reach(l, m.after);
  let deepest = 0, hits = 0;
  for (const i of m.cleared) if (soaked[i]) {
    deepest = Math.max(deepest, row(i) + 1);
    hits++;
  }
  const open = l.winches.filter(w => soaked[w.scoop]).length;
  const escape = advise(l, m.after).connected;
  return (escape ? 1000 : 0) + 20 * deepest + 9 * open + hits;
}

function weights(l: Flight, options: Move[], lengths: number[]) {
  if (options.length === 1) return [each(() => 1)];
  // 同分时每种合法交换等权。只看两手时，能直接出砂就不会为了下手得分而多走。
  const choose = (scores: number[]) => {
    const best = Math.max(...scores);
    const share = 1 / scores.filter(n => n === best).length;
    return scores.map(n => n === best ? share : 0);
  };
  const depths = options.map(m => downhill(l, m));
  const wet = choose(depths);
  const wide = choose(options.map(m => m.cleared.length));
  const fast = choose(lengths.map(n => -n));
  const preview = choose(options.map((m, k) => {
    const after = advise(l, m.after);
    if (after.connected) return 3000;
    return Math.max(...after.choices.map(next => downhill(l, next))) + depths[k] / 1000;
  }));
  const pins = choose(options.map(m => {
    const bonus = m.fired?.reduce((n, f) => n + f.extra.length, 0) ?? 0;
    return bonus * 100 + m.cleared.length;
  }));
  return options.map((_, k): Odds => {
    const any = 1 / options.length;
    return {
      random: any,
      largest: wide[k],
      downhill: wet[k],
      mix: .45 * any + .55 * fast[k],
      precise: .20 * any + .80 * fast[k],
      lookahead: preview[k],
      charm: pins[k],
    };
  });
}

/** 预算内最好走的通关路线，至少有几次必须在两种有效交换中取舍。
 * 没有风羽的关卡不卡步数。只统计走错这一步就会超支的岔路，纯换序不计。 */
export function decisions(l: Flight, budget = l.wind ?? Infinity, start = l.board) {
  const cache = new Map<string, number>();
  function visit(board: Board, left: number): number {
    const advice = advise(l, board);
    if (advice.connected) return 0;
    if (advice.length > left || !advice.next) return Infinity;
    const key = board + '/' + left;
    const known = cache.get(key);
    if (known !== undefined) return known;
    const options = advice.choices.map(m => visit(m.after, left - 1));
    const best = Math.min(...options) + Number(options.includes(Infinity));
    cache.set(key, best);
    return best;
  }
  return visit(start, budget);
}

export function study(l: Flight, start = l.board) {
  const distribution: Record<number, Odds> = {};
  let paths = 0, longest = 0, choicePoints = 0, chains = 0, branchesSeen = 0;
  const first: { move: Move; cost: number }[] = [];
  const fired = new Set<number>();
  const visited = new Set<string>();
  const shortest = advise(l, start).length;

  function visit(board: Board, steps: number, odds: Odds) {
    const help = advise(l, board);
    visited.add(board);
    if (help.connected) {
      paths++;
      longest = Math.max(longest, steps);
      const group = distribution[steps] ??= each(() => 0);
      for (const k of strategies) group[k] += odds[k];
      return;
    }
    const options = branches(l, board);
    if (!options.length || !help.next) throw new Error(l.name + ' 走入死局 ' + board);
    const costs = options.map(m => 1 + advise(l, m.after).length);
    if (costs.some(n => !Number.isFinite(n))) throw new Error(l.name + ' 存在无解分支');
    if (options.length > 1) choicePoints++;
    const splits = weights(l, options, costs);
    options.forEach((m, i) => {
      if (steps === 0) first.push({ move: m, cost: costs[i] });
      for (const pin of m.fired ?? []) if (pin.extra.length) fired.add(pin.cell);
      if ((m.fired?.length ?? 0) > 1) chains++;
      branchesSeen++;
      visit(m.after, steps + 1, each(k => odds[k] * splits[i][k]));
    });
  }
  visit(start, 0, each(() => 1));
  function pass(limit: number) {
    return each(k => Object.entries(distribution)
      .reduce((p, [n, group]) => p + (+n <= limit ? group[k] : 0), 0));
  }
  const mean = each(k => Object.entries(distribution).reduce((p, [n, group]) => p + +n * group[k], 0));
  function attempts(wind: number) {
    return each(k => {
      let remaining = 1, tries = 1;
      for (let n = wind; n < longest; n++) {
        remaining *= 1 - pass(n)[k];
        tries += remaining;
      }
      return tries;
    });
  }
  return { shortest, longest, paths, distinct: visited.size, choicePoints, first, fired, chains, mean, distribution,
    branchesSeen, pass, attempts };
}

/** 计算连续首过的联合概率。各关权重不平均，不把重试后的胜利当作首过。 */
export function streak(rates: Odds[]) {
  return each(k => rates.reduce((p, s) => p * s[k], 1));
}

/** 每段都按原配独立尝试至多三次，抵达后不重试之前的段落。 */
export function withinThree(rates: Odds) {
  return each(k => 1 - (1 - rates[k]) ** 3);
}

/** 照着初见机关的手势走第一步，后续仍由同一策略选择。 */
export function followDemo(level: Flight, cap: number, normal: Odds) {
  const move = level.demonstrate && advise(level, level.board).next;
  if (!move) return normal;
  return study(level, move.after).pass(cap - 1);
}

export function expedition(legs: Flight[]) {
  const parts = legs.map(level => {
    const stats = study(level), cap = level.wind ?? stats.longest;
    const normal = stats.pass(cap);
    return { ...stats, cap, decisions: decisions(level, cap), normal, demo: followDemo(level, cap, normal),
      tries: stats.attempts(cap), gold: stats.pass(stats.shortest) };
  });
  const sum = (fn: (x: typeof parts[number]) => number) => parts.reduce((n, s) => n + fn(s), 0);
  const win = (mode: 'normal' | 'gold' | 'demo') => streak(parts.map(s => s[mode]));
  return {
    parts, decisions: sum(s => s.decisions), shortest: sum(s => s.shortest), longest: sum(s => s.longest), wind: sum(s => s.cap),
    typical: sum(s => s.mean.random), normal: win('normal'), demo: win('demo'), gold: win('gold'),
    withinThree: streak(parts.map(s => withinThree(s.normal))),
    retries: each(k => sum(s => s.tries[k] - 1)),
  };
}
