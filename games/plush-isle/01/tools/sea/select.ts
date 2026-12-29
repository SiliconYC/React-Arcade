import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { compileLeg } from '../../src/game/compile';
import type { LegSpec } from '../../src/game/spec';
import { distance, graph, WIN, chart, usableExits } from './graph';
import { forecast } from './pressure';
import { introduces, recipes, type Recipe } from './itinerary';

interface Draft { round: number; spec: LegSpec }

export function rate(r: Recipe, draft: Draft) {
  const { spec, round } = draft;
  const l = compileLeg(spec);
  const g = graph(l, 10000);
  const n = g.list[0], wind = l.wind ?? g.cap;
  if (g.stuck || n.min > wind || n.min < r.min) return;
  if (!usableExits(g)) return;
  const rows = chart(g, true);
  const random = forecast(g, 'random');
  const casual = forecast(g, 'casual');
  const planner = forecast(g, 'planner');
  const demo = forecast(g, 'casual', true);
  const base = n.edges.filter(e => distance(g.list, e.next) < wind);
  const first = base.find(e => e.id === rows[0][1])!;
  if (!introduces(l, first.id, r.introduce)) return;
  const poor = n.edges.length - base.length;
  const glide = n.edges.filter(e => distance(g.list, e.next) < g.cap);
  let relay = false, ordinary = false, chain = 0;
  const seen = new Set<string>(), shapes = new Set<string>();
  for (const node of g.list) for (const e of node.edges) {
    if (node.depth + 1 + distance(g.list, e.next) > wind) continue;
    if (e.next === WIN) {
      if (l.winches.every(w => node.state.board[w.scoop] !== '.')) relay = true;
      else ordinary = true;
    }
    chain = Math.max(chain, e.waves);
    for (const x of e.fired) seen.add(x);
    for (const x of e.shapes) shapes.add(x);
  }
  if (r.pins.some(id => !seen.has(id)) || (r.key === '12-2' && !relay)) return;
  const target = r.aim[1], hard = r.number >= 5 && r.number <= 10;
  const want = hard ? Math.max(.71, r.aim[2] - .028) : r.aim[2];
  const err = (a: number, b: number) => Math.abs(a - b);
  const shuffle = casual.shuffles / casual.spent;
  const early = casual.early;
  const opening = casual.loss[wind - 1];
  const score = !l.wind ? Math.abs(n.edges.length - (r.number === 1 ? 1 : 3)) + g.list.length / 200 :
    err(random.win, r.aim[0]) * .43 + err(casual.win, target) * 3.4 +
    err(planner.win, want) * (hard ? 2.5 : .88) + 1.19 * early + 1.34 * shuffle +
    .29 * (casual.loss[wind - 2] || 0) + Number(first.shuffle) * .52 +
    Number(chain === 1) * .12 + Number(!shapes.size) * .09 +
    Number(poor > 0) * 2.65 + poor * .2 + opening * 4 + (n.edges.length - glide.length) * .33 +
    Number(planner.win < casual.win) * .32 + Number(n.min === wind) * .08 +
    Math.max(0, wind - 1 - n.min) * .034 + Math.max(0, .42 - demo.win) * 1.6 +
    Number(r.key === '12-2' && !ordinary) * 3 + Math.max(0, .52 - casual.win) * 1.5;
  const round5 = (x: number) => Math.round(x * 100000) / 100000;
  return {
    key: r.key, round, score: round5(score), min: n.min, wind: l.wind, first: n.edges.length, poor,
    rates: [random.win, casual.win, planner.win, demo.win].map(round5),
    danger: [opening, early, shuffle].map(round5), spec, chain,
    shapes: [...shapes], states: g.list.length, edges: g.transitions, hints: rows.length,
  };
}

const [folder, out, filter, ...inputs] = process.argv.slice(2);
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url && folder && out && inputs.length) {
  const root = resolve(folder);
  const dirs = inputs.map(path => join(root, path));
  mkdirSync(join(root, out), { recursive: true });
  for (const r of recipes) {
    if (filter !== 'all' && !filter.split(',').includes(r.key)) continue;
    const name = r.key + '.json';
    const dest = join(root, out, name);
    type Review = NonNullable<ReturnType<typeof rate>>;
    const keep: Review[] = existsSync(dest) ? JSON.parse(readFileSync(dest, 'utf8')) : [];
    for (const d of dirs) {
      const path = join(d, name);
      if (!existsSync(path)) continue;
      let list: Draft[];
      try { list = JSON.parse(readFileSync(path, 'utf8')); } catch { continue; }
      for (const draft of list) {
        if (keep.some(x => x.round === draft.round && JSON.stringify(x.spec) === JSON.stringify(draft.spec))) continue;
        const item = rate(r, draft);
        if (item) keep.push(item);
      }
    }
    if (!keep.length) continue;
    keep.sort((a, b) => a.score - b.score || a.round - b.round);
    writeFileSync(dest, JSON.stringify(keep, null, 2));
    const c = keep[0];
    console.log(r.key, c.score, c.rates, c.danger, c.poor);
  }
}
