import { LIMIT, WIN, probabilities, type Graph, type Profile } from './graph';

/** 只保留相同规则已算出的有向边和取样权重。每一局仍逐手抽样，不按预估过关率直接抽输赢。 */
export interface Policy {
  wind: number;
  cue: boolean;
  first: number;
  offsets: Uint32Array;
  to: Int32Array;
  cdf: Float64Array;
  shuffle: Uint8Array;
  combo: Uint8Array;
  least: Uint8Array;
}

export function compilePolicy(g: Graph, player: Profile): Policy {
  const offsets = new Uint32Array(g.list.length + 1);
  const to = new Int32Array(g.transitions);
  const cdf = new Float64Array(g.transitions);
  const shuffle = new Uint8Array(g.transitions);
  const combo = new Uint8Array(g.transitions);
  const least = new Uint8Array(g.list.length);
  let k = 0;
  for (const [i, node] of g.list.entries()) {
    offsets[i] = k;
    least[i] = Number.isFinite(node.min) ? node.min : 255;
    const p = probabilities(node, player);
    let sum = 0;
    for (const [j, e] of node.edges.entries()) {
      to[k] = e.next;
      cdf[k] = sum += p[j];
      shuffle[k] = Number(e.shuffle);
      combo[k] = e.waves;
      k++;
    }
    if (!node.edges.length) throw Error('死局 ' + g.level.name + ' 节点 ' + i);
    cdf[k - 1] = 1;
  }
  offsets[g.list.length] = k;
  const [a, b] = g.level.example;
  const first = g.list[0].edges.findIndex(e => (e.id >> 1) === Math.min(a, b) && e.id % 2 === Number(Math.abs(b - a) > 1));
  if (first < 0) throw Error('教学首手未入图');
  return { wind: g.level.wind ?? 0, cue: g.level.demonstrate, first, offsets, to, cdf, shuffle, combo, least };
}

export function confidence(hits: number, n: number) {
  const z = 1.95996398454, y = hits / n, divisor = 1 + z * z / n;
  const center = (y + z * z / (2 * n)) / divisor;
  const range = z * Math.sqrt((y * (1 - y) + z * z / (4 * n)) / n) / divisor;
  return [Math.max(0, center - range), Math.min(1, center + range)];
}

export function simulate(legs: Policy[], runs: number, seed: number, watch = false, extra = 0) {
  if (!Number.isInteger(runs) || runs < 1 || runs > 10000000 ||
      !Number.isInteger(seed) || !seed || ![-1,0,1].includes(extra)) throw Error('抽样参数超界');
  let state = seed >>> 0;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const misses = legs.map(() => 0);
  let wins = 0, steps = 0, chains = 0, shuffles = 0, perfect = 0, budgetRisk = 0, earlyRisk = 0;
  let made = 0;
  const optimum = legs.reduce((n, l) => n + l.least[0], 0);
  trips: for (let run = 0; run < runs; run++) {
    let used = 0;
    for (let phase = 0; phase < legs.length; phase++) {
      const l = legs[phase], limit = l.wind ? l.wind + extra : 121;
      let i = 0, move = 0;
      while (i >= 0 && move < limit) {
        let e = l.offsets[i];
        if (!move && watch && l.cue) e = l.first;
        else {
          const r = random();
          while (r >= l.cdf[e]) e++;
        }
        move++;
        steps++;
        if (l.combo[e] > 1) chains++;
        i = l.to[e];
        if (i >= 0 && move < limit && l.least[i] > limit - move) {
          i = LIMIT;
          budgetRisk++;
          if (limit - move >= 3) earlyRisk++;
        } else if (l.shuffle[e] && move < limit) shuffles++;
      }
      if (i !== WIN) { misses[phase]++; continue trips; }
      used += move;
    }
    wins++;
    made += used;
    if (used === optimum) perfect++;
  }
  return { wins, runs, seed, steps, rate: wins / runs, ci: confidence(wins, runs),
    perfect, chains, shuffles, misses, budgetRisk, earlyRisk, mean: wins ? made / wins : null };
}
