import assert from 'node:assert/strict';
import { allLegs, trips, type Flight } from '../../src/game/levels';
import { SIDE, isPatch, type Move } from '../../src/game/board';
import { Journey } from '../../src/game/flight';
import { HZ, GRAIN, WIDTH } from '../../src/game/sand';
import { stableStart } from '../../src/game/fall';
import { action, clearTo, playPocket, ready, type Position } from '../../src/game/pocket';
import { follow, guide } from '../../src/game/hint';
import { items } from '../../src/game/items';
import { graph, chart, distance, exitRoutes, WIN, type Graph } from './graph';

const check = { levels: trips.length, segments: allLegs.length, openers: 0, riskyOpeners: 0, openingReplays: 0,
  states: 0, edges: 0, budgets: 0, choices: 0, stranded: 0, invalid: 0, stale: 0,
  exits: 0, stars: 0, singleSides: 0, plays: 0, moves: 0, longest: 0, waitForSand: 0, physical: 0, wins: 0, stops: 0, lastWind: 0, sweeps: 0, shuffles: 0 };
const charms = new Set<string>(), specials = new Set<string>(), directions = new Set<string>();
const key = (s: Position) => JSON.stringify([s.board,s.goals,s.pins.map(p=>[p.item,p.cell])]);

/** 同一盘可能以不同剩余风羽抵达，验证 (局面、手数) 而非只证最短路线。 */
function audit(g: Graph, label: string, extra: number) {
  const { level: l, list } = g;
  const wind = l.wind ? l.wind + extra : g.cap;
  const pending: [number,number,number][] = [[0,0,wind]];
  const visited = new Set<number>();
  while (pending.length) {
    const [i, cursor, left] = pending.pop()!;
    const code = i * (g.cap + 1) + left;
    if (visited.has(code)) continue;
    visited.add(code);
    const { state: s, edges, min } = list[i];
    const line = l.chart![cursor];
    check.budgets++;
    assert.ok(!ready(l,s) && min > 0 && min <= left, label + ' 不应交还死局');
    assert.equal(line[0], min, label + ' 距离失效');
    const { choices, next, length } = guide(l, s.board, s.pins, s.goals, cursor);
    if (!choices.length) check.stranded++;
    assert.equal(choices.length, edges.length);
    if (!next || !choices.length || length > left) check.stale++;
    assert.ok(next && choices.length && length <= left);
    assert.ok(stableStart(s.board, l.pocket!.flow));
    let safe = 0;
    for (const [j,e] of edges.entries()) {
      check.choices++;
      const m = choices[j];
      assert.equal(action(m.a,m.b), e.id);
      const nextId = follow(l, cursor, m);
      const need = 1 + distance(list,e.next);
      if (i === 0 && !extra) {
        check.openers++;
        if (need > left) check.riskyOpeners++;
      }
      if (need > left) {
        // 在正式盘上这一步将留在靠站结算。若有提示索引，必须同样判定步数不足。
        assert.ok(nextId === -2 || l.chart![nextId][0] >= left);
        continue;
      }
      safe++;
      if (m === next) assert.equal(need, length);
      if (e.next === WIN) { assert.equal(nextId, -1); continue; }
      assert.ok(nextId >= 0);
      assert.equal(need, 1 + l.chart![nextId][0]);
      pending.push([e.next,nextId,left-1]);
    }
    if (!safe) check.invalid++;
    assert.ok(safe, label + ' 剩余步数内没有实际出路');
  }
}

function verifyGrains(game: Journey, label: string) {
  const { board, sand, level } = game;
  const used = new Set<number>();
  let out = 0;
  for (const g of sand.grains) {
    if (g.escaped) { out++; continue; }
    const cell = (Math.floor(g.y / GRAIN) - 1) * SIDE + Math.floor(g.x / GRAIN);
    const id = g.y * WIDTH + g.x;
    assert.ok(!used.has(id) && board[cell] === '.', label + ' 重叠或穿过绣片');
    if (g.star) assert.ok(level.mouths.includes(Math.floor(g.x / GRAIN)));
    used.add(id);
  }
  assert.equal(out, sand.escaped);
  assert.equal(used.size + out, sand.grains.length);
  check.physical++;
}

function control(l: Flight, mode: number, extra: number, label: string, script?: number[]) {
  const game = new Journey(l, {}, extra);
  let ply = 0;
  check.plays++;
  while (game.playable) {
    const list = game.advice.choices;
    assert.ok(list.length && game.canSuggest && game.advice.next && game.advice.length <= game.remaining);
    const pick = (m: Move) => game.cost(m);
    const want = script?.[ply];
    const m = want !== undefined ? list.find(m => action(m.a,m.b) === want)! :
      mode === 0 ? game.advice.next :
      mode === 1 ? list.find(m => pick(m) === game.remaining) ?? game.advice.next :
      mode === 2 ? list.find(m => pick(m) > game.remaining) ?? list.at(-1)! :
      list[(ply * 11 + mode * 3 + extra) % list.length];
    assert.ok(m);
    const expected = playPocket(l, game, m, pick(m) <= game.remaining);
    const back = (mode + ply) % 2;
    const [a,b] = back ? [m.b,m.a] : [m.a,m.b];
    assert.ok(game.trySwap(a,b,back ? 1 : 0));
    let frames = 0, wait = 0;
    const settle = mode % 3 === 1 ? 72 : mode % 3 === 2 ? 9 : 0;
    while (game.swap || game.leaving && !game.outcome || game.playable && game.idle * HZ < settle) {
      if (!game.swap && game.leaving) wait++;
      assert.ok(++frames < 12*HZ, label + ' 第' + (ply+1) + '手动画或真实星砂超时');
      game.step();
      assert.equal(!!game.outcome, game.sand.escaped > 0);
    }
    assert.equal(key(game), key(expected), label + ' 画面状态与规则不一致');
    assert.ok(!game.stranded, label + ' 未重排的死局');
    assert.equal(!!game.outcome, expected.connected, label + ' 出砂与预测不符');
    if (game.outcome && !game.remaining) check.lastWind++;
    check.longest = Math.max(check.longest,frames);
    check.waitForSand = Math.max(check.waitForSand,wait);
    check.moves++;
    ply++;
    verifyGrains(game,label);
    if (mode === 4 && game.canUndo && !script) {
      const copy = game.sand.copy();
      game.undo();
      assert.ok(game.trySwap(b,a,back ? 1 : 0));
      for (let k=0;k<frames;k++) game.step();
      assert.equal(key(game), key(expected));
      assert.deepEqual(game.sand.grains, copy.grains, label + ' 撤回后砂流未复现');
    }
  }
  if (game.outcome) check.wins++;
  else {
    assert.ok(game.docked && (game.headwind || game.remaining === 0));
    check.stops++;
  }
  if (mode < 2 || script) assert.ok(game.outcome && game.sand.escaped, label + ' 规划路线未出砂');
  return game;
}

function relayPath(g: Graph, relay: boolean): number[] | undefined {
  const queue: [number, number[]][] = [[0,[]]];
  const seen = new Set<number>();
  for (const [id, route] of queue) {
    if (seen.has(id) || route.length >= g.level.wind!) continue;
    seen.add(id);
    const n = g.list[id];
    for (const e of n.edges) {
      const path = [...route,e.id];
      if (e.next === WIN && g.level.winches.every(w => !clearTo(g.level,n.state.board,w.scoop)) === relay) return path;
      if (e.next >= 0) queue.push([e.next,path]);
    }
  }
}

const mask = process.argv.slice(2).map(Number).filter(Number.isInteger);
for (const t of trips) {
  if (mask.length && !mask.includes(t.index + 1)) continue;
  for (const [leg, l] of t.legs.entries()) {
    const label = (t.index+1) + '-' + (leg+1);
    const g = graph(l);
    const rows = chart(g,true);
    assert.deepEqual(l.chart,rows,label + ' 提示过期');
    assert.equal(g.stuck,0,label + ' 在步数上限内存在无法交换的盘');
    check.states += g.list.length;
    check.edges += g.transitions;
    check.shuffles += g.shuffles;
    directions.add(l.pocket!.flow);
    assert.ok(rows[0][1] === action(...l.example), label + ' 数据示范不在最短路');
    const touched = new Set<string>();
    for (const n of g.list) {
      for (const e of n.edges) {
        if (n.depth + 1 + distance(g.list,e.next) > (l.wind ?? g.cap)) continue;
        for (const id of e.fired) { touched.add(id); charms.add(id); }
        for (const k of e.shapes) specials.add(k);
        check.sweeps += e.shapes.length;
      }
    }
    for (const pin of l.pins) assert.ok(touched.has(pin.item),label + ' 道具无法在通关路线触发 ' + pin.item);
    // 每颗金星都要在一条原配路线里亲自穿底。
    assert.ok(l.winches.every(w => !clearTo(l,l.board,w.scoop)),label + ' 木轮开局已接通');
    const routes = exitRoutes(g);
    for (const x of l.mouths) {
      const route = routes.get(x);
      const ref = label + ' 第 ' + (x-l.left+1) + ' 列';
      check.exits++;
      assert.ok(route?.length,ref + ' 出口不可达');
      const run = control(l,0,0,ref,route);
      assert.equal(run.turns,route.length);
      assert.ok(clearTo(l,run.board,SIDE*(SIDE-1)+x),ref + ' 未打通');
      const star = run.sand.grains.find(p => p.star && Math.floor(p.x/GRAIN)===x);
      assert.ok(star,ref + ' 没有金星');
      for (let i=0;i<3*HZ && !star.escaped;i++) run.step();
      assert.ok(star.escaped && Math.floor(star.x/GRAIN)===x, ref + ' 金星没有从标记处穿底');
      check.stars++;
    }
    if (l.pocket!.flow === 'out') {
      const sides = exitRoutes(g,true);
      assert.equal(sides.size,2,label + ' 两侧中缝需要各有一条单独打通的路线');
      for (const [x,route] of sides) {
        const run = control(l,0,0,label + ' 单独开口',route);
        assert.deepEqual(l.mouths.filter(c => clearTo(l,run.board,SIDE*(SIDE-1)+c)),[x]);
        check.singleSides++;
      }
    }
    if (process.argv.includes('--openings')) {
      // 用两种操作节奏从每一种起手走到底，后续始终按同一套游戏内提示。
      // 一局从推荐方向立即滑，另一局从反向滑，每手之间留 72 帧给砂自然落稳。
      for (const edge of g.list[0].edges) {
        const path = [edge.id];
        const root = rows[0], next = root.findIndex((id,j) => j%2 === 1 && id === edge.id);
        assert.ok(next >= 1, label + ' 起手未进原配路线');
        for (let i=root[next+1];i>=0;i=rows[i][2]) path.push(rows[i][1]);
        assert.equal(path.length, 1 + distance(g.list,edge.next));
        const fast = control(l,0,0,label,path);
        const slow = control(l,1,0,label,path);
        assert.equal(fast.turns,path.length);
        assert.equal(key(fast),key(slow),label + ' 快慢操作终盘不一致');
        assert.deepEqual(fast.arrival,slow.arrival,label + ' 快慢操作结算不一致');
        check.openingReplays += 2;
      }
    }
    audit(g,label,0);
    if (l.wind) audit(g,label,1);
    for (const mode of [0,1,2,3,4,5]) control(l,mode,0,label);
    if (l.wind) for (const mode of [0,1,2,3]) control(l,mode,1,label);
    if (t.spec.feature === 'relay' && l.winches.length === 2) {
      for (const relay of [true,false]) {
        const path = relayPath(g,relay);
        assert.ok(path,label + ' 双结局缺少路线');
        assert.equal(control(l,0,0,label,path).relay,relay);
      }
    }
    if (process.argv.includes('--verbose')) console.log(label, g.list.length, g.transitions);
  }
}
console.log(JSON.stringify({ ...check, charms: [...charms], specials: [...specials], directions: [...directions] },null,2));
if (!mask.length) {
  assert.equal(check.levels,60);
  assert.equal(check.segments,110);
  assert.equal(check.riskyOpeners,0);
  assert.equal(check.stars,check.exits);
  if (process.argv.includes('--openings')) assert.equal(check.openingReplays,check.openers*2);
  assert.deepEqual(charms, new Set(Object.keys(items)));
  assert.deepEqual(specials,new Set(['square','row','column','puff','prism']));
  assert.equal(directions.size, 4);
  assert.equal(check.stale + check.stranded + check.invalid, 0);
  assert.ok(check.lastWind > 0 && check.stops > 0);
}
