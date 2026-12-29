import { col, COUNT, isPatch, row, SIDE, swappedCell, type Move } from '../../src/game/board';
import type { Flight } from '../../src/game/levels';
import { action, clearTo, firstGoals, options, playPocket, type PocketTurn, type Position } from '../../src/game/pocket';

export const WIN = -1, LIMIT = -2;
export const profiles = ['random', 'casual', 'planner'] as const;
export type Profile = typeof profiles[number];
export interface Edge {
  id: number;
  next: number;
  score: number;
  plan: number;
  waves: number;
  shuffle: boolean;
  shapes: string[];
  fired: string[];
  size: number;
  direct: number;
  /** 本手真正清空且已解锁的出口，使用物理盘列号。 */
  exits?: number[];
}

export interface Node {
  state: Position;
  depth: number;
  edges: Edge[];
  min: number;
}

export interface Graph {
  level: Flight;
  cap: number;
  list: Node[];
  order: number[];
  transitions: number;
  shuffles: number;
  stuck: number;
  biggest: number;
}

function signature(state: Position) {
  return state.board + '|' + state.pins.map(p => p.item + p.cell).join(',') + '/' +
    state.goals.need + '/' + state.goals.bows.map(b => b.cell * 3 + b.layers).join(',');
}

// 只用眼前可见的图案估计一手会帮助多少。不会把解表或命中答案当作玩家知识。
function pressure(level: Flight, board: string, x: number, through: number, cleared: readonly number[]) {
  let left = 0, hit = 0;
  const down = level.pocket!.flow === 'down';
  for (let y = level.top; y <= through; y++) {
    const cell = y * SIDE + x;
    if (!isPatch(board[cell])) continue;
    left++;
    if (down ? cleared.includes(cell) : cleared.some(i => row(i) === y &&
      (level.pocket!.flow !== 'out' || (col(i) < (SIDE >> 1)) === (x < (SIDE >> 1))))) hit++;
  }
  return hit ? Math.min(left, hit) * (1 + 1.2 / left) + (hit >= left ? 2 : 0) : 0;
}

export function instinct(level: Flight, state: Position, m: Move) {
  const { a, b, cleared } = m;
  let route = 0;
  for (const x of level.mouths) route = Math.max(route, pressure(level, state.board, x, SIDE - 1, cleared));
  for (const { scoop } of level.winches) route += pressure(level, state.board, col(scoop), row(scoop), cleared);
  let target = 0;
  if (state.goals.need) {
    for (const i of cleared) if (state.board[swappedCell(i, a, b)] === level.pocket!.collect![0]) target++;
    target = Math.min(target, state.goals.need);
  }
  for (const bow of state.goals.bows) {
    const cell = swappedCell(bow.cell, a, b), layers = bow.layers;
    if (cleared.includes(cell)) target += 1.5 * layers;
    else if (cleared.some(i => Math.abs(i - cell) === 1 || Math.abs(i - cell) === SIDE)) target += 1.5;
  }
  return .26 * (cleared.length - 3) + .82 * route + .72 * target + (m.sweeps?.length ? .6 : 0) + (m.fired?.length ? .35 : 0);
}

export function planScore(level: Flight, state: Position, m: Move, t: PocketTurn, instinctValue: number) {
  if (t.connected) return 60;
  const cleared = t.waves.flatMap(w => w.match.cleared);
  let route = 0;
  for (const x of level.mouths) route = Math.max(route, pressure(level, state.board, x, SIDE - 1, cleared));
  for (const { scoop } of level.winches) route += pressure(level, state.board, col(scoop), row(scoop), cleared);
  const goals = (s: Position) => s.goals.need + s.goals.bows.reduce((sum, b) => sum + b.layers * 1.6, 0);
  return instinctValue * .16 + route * 1.2 + (goals(state) - goals(t)) * 1.05 + .12 * cleared.length
    + (m.fired?.length ? .15 : 0);
}

export function distance(list: Node[], next: number) {
  return next === WIN ? 0 : next === LIMIT ? Infinity : list[next].min;
}

/** 广度去重确保相同局面按最早到达时的步数展开。每手严格减少绣片，按片数拓扑排序。 */
export function graph(level: Flight, maxNodes = 50000, cap = level.wind ? level.wind + 1 : COUNT) {
  const list: Node[] = [];
  const index = new Map<string, number>();
  const add = (state: Position, depth: number) => {
    const key = signature(state);
    const id = index.get(key);
    if (id !== undefined) return id;
    index.set(key, list.length);
    return list.push({ state, depth, edges: [], min: Infinity }) - 1;
  };
  add({ board: level.board, pins: level.pins, goals: firstGoals(level) }, 0);
  let transitions = 0, stuck = 0, shuffles = 0, biggest = 0;
  const sizes: number[] = [];
  for (const node of list) {
    const { state, depth } = node;
    const moves = options(state);
    if (!moves.length) stuck++;
    sizes.push([...state.board].filter(isPatch).length);
    for (const m of moves) {
      const t = playPocket(level, state, m, depth + 1 < cap);
      const next = t.connected ? WIN : depth + 1 === cap ? LIMIT : add({ board: t.board, goals: t.goals, pins: t.pins }, depth + 1);
      if (list.length > maxNodes) throw new RangeError('图过大');
      const score = instinct(level, state, m);
      const size = t.waves.reduce((n, w) => n + w.match.cleared.length, 0);
      node.edges.push({
        id: action(m.a, m.b), next, score, plan: planScore(level, state, m, t, score),
        waves: t.waves.length, shuffle: !!t.shuffle, size, direct: m.cleared.length,
        exits: t.connected ? level.mouths.filter(x => clearTo(level,t.board,COUNT-SIDE+x)) : undefined,
        shapes: t.waves.flatMap(w => w.match.sweeps?.map(s => s.shape) ?? []),
        // 只把实际多拆了绣片的道具计入收集。空打与相册规则保持一致。
        fired: t.waves.flatMap(w => w.match.fired?.filter(s => s.extra.length).map(s => s.item) ?? []),
      });
      transitions++;
      if (t.shuffle) shuffles++;
      biggest = Math.max(biggest, size);
    }
  }
  const order = Array.from(list.keys()).sort((a, b) => sizes[a] - sizes[b]);
  for (const i of order) {
    for (const edge of list[i].edges) {
      list[i].min = Math.min(list[i].min, 1 + distance(list, edge.next));
      if (edge.next >= 0) {
        const follow = list[edge.next].edges;
        // 看完自己的落块，再估下一轮是否有强力选择。不会看两手之后的答案。
        edge.plan += follow.some(e => e.next === WIN) ? 10 :
          Math.min(5, .42 * Math.max(0, ...follow.map(e => e.score))) + .15 * Math.min(4, follow.length);
      }
    }
  }
  return { level, cap, list, order, transitions, shuffles, stuck, biggest } satisfies Graph;
}

/** 每个有标志的出口都应有一条不用借风的路线。用广度优先的前驱还原首条最短路。 */
export function exitRoutes(g: Graph, alone = false) {
  const routes = new Map<number,number[]>();
  const parent = new Int32Array(g.list.length).fill(-1);
  const via = new Int32Array(g.list.length);
  for (const [i,n] of g.list.entries()) {
    if (n.depth >= (g.level.wind ?? g.cap) || routes.size === g.level.mouths.length) break;
    for (const e of n.edges) {
      if (e.next >= 0 && parent[e.next] === -1) {
        parent[e.next] = i;
        via[e.next] = e.id;
      }
      if (e.exits && (!alone || e.exits.length === 1)) for (const x of e.exits) {
        if (routes.has(x)) continue;
        const path = [e.id];
        for (let k=i;k>0;k=parent[k]) path.push(via[k]);
        routes.set(x,path.reverse());
      }
    }
  }
  return routes;
}

/** 两边分流的左右两道中缝要能分别打通，不能只能跟着另一侧同时开。 */
export function usableExits(g: Graph) {
  const split = g.level.pocket?.flow === 'out';
  if (split && g.level.mouths.length !== 2) return false;
  return exitRoutes(g,split).size === g.level.mouths.length;
}

export function probabilities(node: Node, skill: Profile) {
  const { edges } = node;
  const n = edges.length;
  if (skill === 'random' || n <= 1) return edges.map(() => 1 / n);
  const slip = skill === 'casual' ? .18 : .045;
  const scores = edges.map(e => skill === 'casual' ? .58 * e.score : .91 * e.plan);
  const peak = Math.max(...scores);
  const weights = scores.map(s => Math.exp(s - peak));
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map(w => slip / n + (1 - slip) * w / total);
}

/** 固定策略下的精确过关概率。遍历每个合法分支，显式计入剩余手数。 */
export function evaluate(g: Graph, distribution: (n: Node) => number[], wind = g.level.wind ?? g.cap) {
  const memo = new Map<number, number>();
  const dist = g.list.map(distribution);
  function step(i: number, remaining: number): number {
    if (i === WIN) return 1;
    if (i === LIMIT || g.list[i].min > remaining) return 0;
    const code = i * (g.cap + 1) + remaining;
    const old = memo.get(code);
    if (old !== undefined) return old;
    let p = 0;
    for (const [k, e] of g.list[i].edges.entries()) p += dist[i][k] * step(e.next, remaining - 1);
    memo.set(code, p);
    return p;
  }
  // 固定某个开局后，其余手数才由策略选择。共用同一份缓存。
  return { win: step(0, wind), opening: g.list[0].edges.map(e => step(e.next, wind - 1)) };
}

export function chances(g: Graph, skill: Profile, wind = g.level.wind ?? g.cap) {
  return evaluate(g, n => probabilities(n, skill), wind);
}

export function chance(g: Graph, skill: Profile, wind = g.level.wind ?? g.cap) {
  return chances(g, skill, wind).win;
}

/** 只导出能接回成功路径的边。叶子 -1 已通，缺边表示加一羽仍不够。 */
export function chart(g: Graph, preferred = false) {
  const demo = action(...g.level.example);
  const rows: number[][] = [];
  const ids = new Map<number, number>();
  function visit(i: number): number {
    if (i === WIN) return WIN;
    const id = ids.get(i);
    if (id !== undefined) return id;
    const node = g.list[i];
    const line = [node.min];
    const next = rows.push(line) - 1;
    ids.set(i, next);
    for (const e of node.edges.slice().sort((a, b) =>
      distance(g.list, a.next) - distance(g.list, b.next) ||
      (preferred && !i ? Number(b.id === demo) - Number(a.id === demo) : 0) || b.plan - a.plan || a.id - b.id)) {
      if (node.depth + 1 + distance(g.list, e.next) <= g.cap) line.push(e.id, visit(e.next));
    }
    return next;
  }
  visit(0);
  return rows;
}
