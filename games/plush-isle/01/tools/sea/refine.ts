import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SIDE } from '../../src/game/board';
import { compileLeg } from '../../src/game/compile';
import { action, editorCode, firstGoals, options, playPocket } from '../../src/game/pocket';
import type { LegSpec } from '../../src/game/spec';
import { introduces, recipes, type Recipe } from './itinerary';
import { draft, scout } from './forge';
import { chart, distance, graph, type Graph, usableExits, WIN } from './graph';
import { forecast } from './pressure';
import { rate } from './select';

interface Seed { round: number; spec: LegSpec }
/** 继承袋形，换一到三枚底色或挪动出砂口。保持章内同一组道具、机关和目标。 */
function mutate(r: Recipe, round: number, base: Seed[], plus: boolean) {
  let seed = (round * 271139 + 4531) >>> 0;
  function draw(n: number) {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return Math.floor(n * seed / 4294967296);
  }
  const n = draw(10);
  if (!base.length || n === 9) return draft(r, round);
  const slot = Math.floor((draw(1000) / 1000) ** 1.7 * base.length);
  const spec = structuredClone(base[slot].spec);
  delete spec.example;
  const p = spec.pocket!;
  if (plus && draw(3)) spec.wind = r.wind + 1;
  const alter = n < 4 && p.flow === 'down';
  if (alter) {
    const count = r.wheels === 2 ? 2 : 1 + draw(3);
    const xs = Array.from({ length: r.width }, (_, k) => k + 1);
    while (xs.length > count) xs.splice(draw(xs.length), 1);
    p.exits = xs;
    for (const [i, wheel] of (spec.route?.wheels ?? []).entries()) wheel[1] = r.height * 10 + xs[i];
  }
  const slots = spec.rows.flatMap((s, y) => [...s].flatMap((c, x) => c === '.' || c === 'B' ? [] : [10 * (y + 1) + x + 1]));
  const count = alter && n === 1 ? 0 : 1 + draw(3);
  for (let i = 0; i < count; i++) {
    const id = slots[draw(slots.length)];
    const [y, x] = [Math.floor(id / 10) - 1, id % 10 - 1];
    const line = spec.rows[y];
    const c = 'HLFPMC'[draw(r.number <= 8 ? 5 : 6)];
    spec.rows[y] = line.slice(0, x) + c + line.slice(x + 1);
  }
  if (draw(5) === 0 && (spec.pins?.length || p.bows?.length)) {
    const coords = [...spec.pins ?? [], ...p.bows ?? []];
    const free = slots.filter(x => !coords.some(([k]) => k === x));
    coords[draw(coords.length)][0] = free[draw(free.length)];
  }
  if (p.collect && r.number !== 16 && draw(6) === 0) p.collect[0] = 'HLFPMC'[draw(6)] as typeof p.collect[0];
  return spec;
}

function assess(r: Recipe, g: Graph) {
  const root = g.list[0], budget = g.level.wind!;
  if (root.min < r.min || root.min >= budget || g.stuck || root.edges.length < 3 ||
      root.edges.some(e => distance(g.list, e.next) >= budget)) return;
  if (!usableExits(g)) return;
  const sample = forecast(g, 'casual');
  if (Math.abs(sample.win - r.aim[1]) > .155 || sample.early > .19 || sample.shuffles / sample.spent > .16) return;
  if (r.number <= 11 && sample.early > .104) return;
  const hard = r.number >= 5 && r.number <= 10;
  const plan = forecast(g, 'planner').win;
  if (plan < sample.win + .023 || plan < .65 || (hard && plan > (r.number === 7 ? .96 : .911))) return;
  const simple = forecast(g, 'random').win;
  if (simple + .142 > sample.win) return;
  const preferred = chart(g)[0][1];
  let first = root.edges.find(e => e.id === preferred)!;
  if (r.number === 37 && r.leg === 0 || r.number === 25 || r.number === 26) {
    const state = { board: g.level.board, pins: g.level.pins, goals: firstGoals(g.level) };
    const demo = options(state).find(m => {
      const e = root.edges.find(x => x.id === action(m.a,m.b))!;
      if (distance(g.list, e.next) + 1 !== root.min || !introduces(g.level, e.id, r.introduce)) return false;
      const t = playPocket(g.level, state, m);
      return t.waves[0].shift.filter(Boolean).length >= 2 && g.level.mouths.some(c => t.board[g.level.top * SIDE + c] === '.') &&
        (!r.ties || t.goals.bows.map(b => b.layers).join('') !== r.ties);
    });
    if (!demo) return;
    first = root.edges.find(e => e.id === action(demo.a, demo.b))!;
  }
  if (!introduces(g.level, first.id, r.introduce) || first.shuffle) return;
  const fired = new Set<string>();
  let relay = false, ordinary = false;
  for (const node of g.list) for (const e of node.edges) {
    if (node.depth + 1 + distance(g.list, e.next) > budget) continue;
    for (const id of e.fired) fired.add(id);
    if (e.next === WIN && g.level.winches.length === 2) {
      if (g.level.winches.every(w => node.state.board[w.scoop] !== '.')) relay = true;
      else ordinary = true;
    }
  }
  if (r.pins.some(id => !fired.has(id)) || r.key === '12-2' && (!relay || !ordinary)) return;
  const target = hard ? r.aim[2] - .056 : r.aim[2];
  const score = 3.6 * Math.abs(sample.win - r.aim[1]) + .45 * Math.abs(simple - r.aim[0]) +
    Math.abs(plan - target) * (hard ? 2.1 : .85) + sample.early * 2.8 + sample.shuffles / sample.spent * 1.7;
  return { score, first };
}

const [root, filter, offset, iterations, folder = '调优', plus] = process.argv.slice(2);
const dir = join(root,folder);
mkdirSync(dir, { recursive: true });
for (const id of filter.split(',')) {
  const r = recipes.find(x => x.key === id)!;
  const read = (name: string) => {
    const file = join(root, name, r.key + '.json');
    return existsSync(file) ? JSON.parse(readFileSync(file,'utf8')) : [];
  };
  const base: Seed[] = [...read('本底'), ...read('入围'), ...read('复选'), ...read('候选')];
  const shortlist = read(folder) as NonNullable<ReturnType<typeof rate>>[];
  const seen = new Set<string>();
  let legal = 0, checks = 0;
  for (let i = 0; i < Number(iterations); i++) {
    const round = Number(offset) + i;
    try {
      const spec = mutate(r, round, base, !!plus);
      if (!spec) continue;
      const sig = JSON.stringify(spec);
      if (seen.has(sig)) continue;
      seen.add(sig);
      const level = compileLeg(spec);
      if (!scout(level, { ...r, wind: level.wind! }, round)) continue;
      legal++;
      const g = graph(level, plus ? 3230 : 1580, level.wind);
      const test = assess(r,g);
      if (!test || (shortlist.length > 1 && test.score > shortlist[0].score + .1)) continue;
      checks++;
      const a = test.first.id >> 1, b = a + (test.first.id % 2 ? SIDE : 1);
      spec.example = [editorCode(level, a), editorCode(level, b)];
      const result = rate(r, { round, spec });
      if (!result || result.poor > 0) continue;
      shortlist.push(result);
      shortlist.sort((a, b) => a.score - b.score);
      shortlist.length = Math.min(shortlist.length, 10);
      writeFileSync(join(dir,id+'.json'),JSON.stringify(shortlist, null, 2));
      if (shortlist[0].score < .31 && shortlist.length > 1) break;
    } catch (err) {
      if (!(err instanceof Error) || !/图过大|成线|组合|开局悬空|收集目标错误/.test(err.message)) throw err;
    }
  }
  const best = shortlist[0];
  console.log(id, legal, checks, shortlist.length, best?.score, best?.rates, best?.danger);
}
