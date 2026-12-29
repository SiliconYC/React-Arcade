import { distance, probabilities, WIN, type Graph, type Profile } from './graph';

/** 数完每个带剩余手数的节点。风险在真正失去最后一条可行路线的那一手计入。 */
export function forecast(g: Graph, skill: Profile, demo = false, budget = g.level.wind ?? g.cap) {
  const dist = g.list.map(n => probabilities(n, skill));
  const odds = new Float64Array(g.list.length);
  const pending = new Set<number>();
  let win = 0, fast = 0, shuffles = 0, spent = 0, early = 0, decisions = 0;
  const loss = Array<number>(budget + 1).fill(0);
  const [a,b] = g.level.example;
  let states = new Map([[0, 1]]);
  for (let left = budget; left && states.size; left--) {
    for (const [index, p] of states) {
      const node = g.list[index], opening = index === 0 && demo && g.level.demonstrate;
      spent += p;
      if (node.edges.length > 1) decisions += p;
      for (const [k, edge] of node.edges.entries()) {
        const weight = opening ? Number((edge.id >> 1) === Math.min(a, b) && edge.id % 2 === Number(Math.abs(a - b) > 1)) : dist[index][k];
        if (!weight) continue;
        const route = p * weight;
        if (edge.next === WIN) {
          win += route;
          if (budget - left + 1 === g.list[0].min) fast += route;
        } else if (distance(g.list, edge.next) >= left) {
          loss[left - 1] += route;
          if (left >= 4) early += route;
        } else {
          odds[edge.next] += route;
          if (edge.shuffle) shuffles += route;
          pending.add(edge.next);
        }
      }
    }
    states = new Map();
    for (const k of pending) { states.set(k, odds[k]); odds[k] = 0; }
    pending.clear();
  }
  return { win, fast, early, loss, shuffles, spent, decisions };
}
