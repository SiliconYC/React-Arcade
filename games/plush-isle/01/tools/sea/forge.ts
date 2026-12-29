import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { editorCode, options, firstGoals, playPocket, type Position } from '../../src/game/pocket';
import { compileLeg, type Flight } from '../../src/game/compile';
import type { LegSpec, PocketSpec, Route } from '../../src/game/spec';
import { isPatch, SIDE, swappedCell, type Color } from '../../src/game/board';
import { introduces, recipes, type Recipe } from './itinerary';
import { chance, chart, distance, graph, instinct, profiles, usableExits, WIN } from './graph';

function random(seed: number) {
  return (max: number) => {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return Math.floor(max * seed / 4294967296);
  };
}

export function draft(r: Recipe, round: number): LegSpec | undefined {
  const { width: w, height: h, number, flow, form, min, wind } = r;
  const draw = random((round * 1209037 + number * 44137 + r.leg * 241771) >>> 0);
  const pick = <T>(a: T[]) => a[draw(a.length)];
  const sparse = round >= 30001 && number >= 25;
  const colors = sparse ? 6 : number === 1 ? 3 : number <= 4 ? 4 : number <= 8 ? 4 + draw(2) : number <= 14 ? 5 : 5 + draw(2);
  const rows: string[] = [];
  const mirror = draw(2);
  const target = r.collect ? (number === 16 ? 'H' : 'HLFPMC'[draw(colors)]) as Color : undefined;
  const drop = Array.from({ length: w }, (_, x) => {
    const edge = Math.min(x, w - x - 1);
    if (form === '坡') return Math.floor((mirror ? x : w - x - 1) / 3);
    if (form === '谷') return Math.min(2, edge);
    if (form === '拱') return Math.max(0, 2 - edge);
    return 0;
  });
  const slots: number[] = [];
  for (let y = 0; y < h; y++) {
    const carve = number >= 28 && round % 3 && y > 0 && y + 1 < h ? draw(3) : 0;
    let line = '';
    for (let x = 0; x < w; x++) {
      if (y < drop[x] || (flow === 'left' && x >= w - carve) || (flow === 'right' && x < carve) ||
        (flow === 'out' && ((carve === 1 && x === w / 2 - 1) || (carve === 2 && x === w / 2)))) {
        line += '.';
        continue;
      }
      let c: string;
      let loops = 0;
      do {
        if (++loops > 30) return;
        c = 'HLFPMC'[draw(colors)];
      } while (sparse && loops === 1 && draw(4) && (line[x - 1] === c || rows[y - 1]?.[x] === c) ||
        line[x - 1] === c && line[x - 2] === c ||
        rows[y - 1]?.[x] === c && (rows[y - 2]?.[x] === c || line[x - 1] === c && rows[y - 1]?.[x - 1] === c));
      line += c;
      slots.push(10 * (y + 1) + x + 1);
    }
    rows.push(line);
  }
  const exits: number[] = [];
  if (flow === 'down') {
    const n = r.wheels === 2 ? 2 : number === 1 ? 1 : number <= 3 ? 1 + draw(2) : 1 + draw(3);
    const possible = Array.from({ length: w }, (_, i) => i + 1).filter(x => h - drop[x - 1] >= Math.min(4, min + 1));
    if (!possible.length) return;
    while (exits.length < n && possible.length) exits.push(possible.splice(draw(possible.length), 1)[0]);
    exits.sort((a,b) => a - b);
  } else if (flow === 'out') exits.push(w / 2, w / 2 + 1);
  else exits.push(flow === 'left' ? w : 1);
  const pocket: PocketSpec = { flow, exits };
  if (target) {
    if (rows.join('').split(target).length - 1 < r.collect) return;
    pocket.collect = [target, r.collect];
  }
  const route: Route = {};
  if (r.wheels) {
    const first = draw(2) ? 1 : w;
    route.wheels = exits.slice(0, r.wheels).map((x, i) => {
      const edge = i ? first === 1 ? w : 1 : first;
      const y = 1 + drop[edge - 1] + draw(number <= 9 ? 2 : 3);
      return [y * 10 + edge, 10 * h + x];
    });
  }
  const spec: LegSpec = { rows, route, pocket, ...(wind && { wind }), ...(r.teach && { demonstrate: true }) };
  let l: Flight;
  try { l = compileLeg(spec); } catch (e) {
    if (!(e instanceof Error) || !e.message.includes('无可消组合')) throw e;
    return;
  }
  const moves = options({ ...l, goals: firstGoals(l) });
  const lower = number <= 3 ? 1 : number < 13 || wind >= 7 ? 3 : 4;
  if (moves.length < lower || moves.length > (number <= 3 ? 6 : wind >= 7 ? 7 : 8)) return;
  const useful = [...new Set(moves.flatMap(m => m.cleared.map(i => editorCode(l, swappedCell(i, m.a, m.b)))))];
  const take = (favorites: number[]) => {
    const pool = favorites.filter(c => slots.includes(c));
    const x = pick(pool.length ? pool : slots);
    slots.splice(slots.indexOf(x), 1);
    return x;
  };
  for (const item of r.pins) {
    const domain = item === 'dart' || item === 'fan' || item === 'anchor' ? (c: number) => c < (h - 1) * 10 :
      item === 'rocket' ? (c: number) => c >= 40 : (c: number) => c >= 20;
    const prefer = useful.filter(domain);
    const code = take((r.introduce === item || draw(3)) && prefer.length ? prefer : slots.filter(domain));
    if (item === 'bloom') {
      const y = Math.floor(code / 10) - 1, x = code % 10 - 1;
      rows[y] = rows[y].slice(0, x) + 'B' + rows[y].slice(x + 1);
      if (target && rows.join('').split(target).length - 1 < r.collect) return;
    } else (spec.pins ??= []).push([code, item]);
  }
  if (r.ties) pocket.bows = [...r.ties].map(s => [take(draw(2) ? useful : slots), Number(s)]);
  return spec;
}

// 初筛只为节省编关时间，绝不参与发布统计。选择器最后仍穷举全部合法操作。
export function scout(l: Flight, r: Recipe, round: number) {
  if (!r.wind) return true;
  const draw = random(round * 7 + 177);
  let wins = 0;
  for (let k = 0; k < 11; k++) {
    let state: Position = { board: l.board, pins: l.pins, goals: firstGoals(l) };
    for (let d = 1; d <= r.wind; d++) {
      const moves = options(state);
      if (!moves.length) return false;
      let m = moves[0], best = -Infinity;
      for (const x of moves) {
        const s = (k < 2 ? 0 : instinct(l, state, x)) - (k === 2 ? 0 : 1.55 * Math.log(-Math.log((1 + draw(99999)) / 100000)));
        if (s > best) { best = s; m = x; }
      }
      const t = playPocket(l, state, m);
      if (t.connected) {
        if (d < r.min) return false;
        wins++;
        break;
      }
      state = t;
    }
    if (k === 6 && !wins) return false;
  }
  return wins >= (r.aim[1] >= .7 ? 4 : 2);
}

function evaluate(r: Recipe, spec: LegSpec, l: Flight, round: number) {
  const g = graph(l, 6000);
  const start = g.list[0];
  if (g.stuck || start.min < r.min || start.min > (l.wind ?? r.min + 2)) return;
  if (!usableExits(g)) return;
  if (!l.wind && (g.shuffles || g.list.some(n => !Number.isFinite(n.min)))) return;
  const p = profiles.map(profile => chance(g, profile));
  if (l.wind && (p[1] > .977 || p[1] < .25 || p[0] > .76 || p[2] < .46)) return;
  const good = start.edges.filter(e => distance(g.list, e.next) < (l.wind ?? g.cap));
  const bad = start.edges.filter(e => distance(g.list, e.next) >= g.cap);
  if (r.number > 3 && (!good.length || good.length * 2 < bad.length)) return;
  // 每一枚绣扣都至少在一条能通关的路线里真正产生作用。
  const seen = new Set<string>();
  const shapes = new Set<string>();
  let relay = false, chains = 0;
  for (const n of g.list) for (const e of n.edges) {
    if (n.depth + 1 + distance(g.list, e.next) > (l.wind ?? g.cap)) continue;
    e.shapes.forEach(s => shapes.add(s));
    e.fired.forEach(s => seen.add(s));
    if (e.next === WIN && !l.winches.some(w => !isPatch(n.state.board[w.scoop]))) relay = true;
    chains = Math.max(chains, e.waves);
  }
  if (r.pins.some(id => !seen.has(id)) || (r.number === 12 && r.leg === 1 && !relay)) return;
  const table = chart(g);
  const first = start.edges.find(e => e.id === table[0][1])!;
  if (!introduces(l, first.id, r.introduce)) return;
  if (r.number === 1 && (start.min !== 1 || first.waves !== 1 || first.shapes.length || start.edges.length > 3)) return;
  if (r.number === 2 && (first.waves < 2 || start.min !== 2)) return;
  if (r.number === 3 && !first.shapes.includes('square')) return;
  const a = first.id >> 1, b = a + (first.id % 2 ? SIDE : 1);
  spec.example = [editorCode(l, a), editorCode(l, b)];
  const miss = p.map((v, i) => Math.abs(v - r.aim[i]));
  const effect = r.pins.length ? Number(!first.fired.length) * .02 : 0;
  const short = Math.max(0, (r.wind - 1 - start.min));
  const score = !r.wind ? Math.abs(start.edges.length - (r.number === 1 ? 1 : 3)) * .3 + g.list.length / 200 :
    miss[0] * .46 + miss[1] * 2.6 + miss[2] * .94 + effect +
    bad.length / start.edges.length * .46 + g.shuffles / g.transitions * .92 +
    Number(first.shuffle) * .5 + short * .058 +
    Number(start.min === r.wind) * .055 + Number(chains === 1) * .082 +
    Number(!shapes.size) * .075 + Number(good.length === 1) * .11 +
    (start.edges.length < 4 ? .04 : 0) + table.length * .000027;
  return { key: r.key, round, spec, score: Number(score.toFixed(5)), p: p.map(x => Number(x.toFixed(5))),
    min: start.min, moves: start.edges.length, good: good.length, bad: bad.length,
    shapes: [...shapes], chains, nodes: g.list.length, edges: g.transitions, shuffles: g.shuffles, chart: table.length };
}

export function search(r: Recipe, from: number, count: number, dir: string) {
  let drafted = 0, scouted = 0, overflow = 0;
  const path = join(dir, r.key + '.json');
  type Candidate = NonNullable<ReturnType<typeof evaluate>>;
  const shortlist: Candidate[] = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
  const t = Date.now();
  for (let round = from; round < from + count; round++) {
    const spec = draft(r, round);
    if (!spec) continue;
    drafted++;
    const level = compileLeg(spec);
    if (!scout(level, r, round)) continue;
    scouted++;
    try {
      const item = evaluate(r, spec, level, round);
      if (!item || shortlist.some(x => x.round === item.round)) continue;
      shortlist.push(item);
      shortlist.sort((a, b) => a.score - b.score || a.round - b.round);
      shortlist.length = Math.min(8, shortlist.length);
      writeFileSync(path, JSON.stringify(shortlist, null, 2));
      if (shortlist[0].score < (r.wind ? .155 : .04) && shortlist.length >= 2) break;
    } catch (e) {
      if (!(e instanceof RangeError) || e.message !== '图过大') throw e;
      overflow++;
    }
  }
  const win = shortlist[0];
  console.log([r.key, drafted, scouted, overflow, shortlist.length,
    win?.score, win?.min, win?.p, win?.nodes, Date.now() - t].join(' '));
}

const [folder, filter, from, count] = process.argv.slice(2);
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url && folder && filter) {
  const dir = resolve(folder);
  mkdirSync(dir, { recursive: true });
  const list = filter.split(',');
  for (const r of recipes) if (list.includes(r.key)) search(r, Number(from), Number(count), dir);
}
