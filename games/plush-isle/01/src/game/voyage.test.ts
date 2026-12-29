import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Journey, type Arrival } from './flight';
import { advise } from './hint';
import { narration } from './feedback';
import { trips, type Flight } from './classic';
import { items } from './items';
import { SIDE, type Move } from './board';
import { HZ } from './sand';
import { keepsakes, pagesOf, rewardsOf } from '../library';
import { combine, grade, mergeRescues, readBook, record, writeBook, type RecordBook } from '../progress';
import { readStop, saveStop } from '../stops';

function clock(g: Journey, n: number) {
  for (let i = 0; i < n; i++) g.step();
}
function play(g: Journey, m = g.advice.next!) {
  assert.ok(g.trySwap(m.a, m.b));
  for (let t = 0; g.swap && t < HZ * 9; t++) g.step();
  assert.equal(g.board, m.after);
}
function solve(l: Flight, bonus = 0) {
  const g = new Journey(l, {}, bonus);
  while (g.playable) play(g);
  clock(g, 4 * HZ);
  assert.ok(g.outcome && !g.exhausted && !g.docked);
  return g.arrival;
}
const first = trips.find(t => t.legs.some(l => l.pins.length))!;
const last = [...trips].reverse().find(t => t.legs.length >= 3)!;
const empty = (): RecordBook => ({ muted: false, rescued: trips.map(() => false), medals: {}, collected: [] });

function storage(t: TestContext, store: 'localStorage' | 'sessionStorage') {
  const old = Object.getOwnPropertyDescriptor(globalThis, store);
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, store, { configurable: true, value: {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, value: string) => values.set(k, value),
    removeItem: (k: string) => { values.delete(k); },
  } });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, store, old);
    else Reflect.deleteProperty(globalThis, store);
  });
  return values;
}

test('无效交换、灯泡和停留不扣风羽。撤回同时还原绣扣、落砂和风羽', () => {
  const l = first.legs[0], g = new Journey(l);
  const initial = g.sand.copy();
  g.suggest();
  assert.ok(g.manualHint);
  for (let k = 0; k < 2; k++) {
    assert.equal(g.trySwap(l.left + l.top * SIDE, l.left + l.top * SIDE + 1), false);
    clock(g, HZ);
    assert.equal(g.remaining, l.wind);
  }
  clock(g, HZ * 10);
  assert.ok(g.help);
  play(g);
  assert.equal(g.remaining, l.wind! - 1);
  assert.ok(g.arrival.charms?.length);
  assert.ok(g.canUndo);
  g.undo();
  assert.equal(g.remaining, l.wind);
  assert.equal(g.turns, 0);
  assert.deepEqual(g.arrival.charms, []);
  assert.deepEqual(g.sand, initial);
});

test('结束入门后允许安静观察。两次误划只提醒灯泡，主动点灯才演示', () => {
  const l = trips.flatMap(t => t.legs).find(l => l.hints === 'request' && !l.demonstrate)!;
  const g = new Journey(l);
  clock(g, 24 * HZ);
  assert.ok(g.nudge && !g.help && !g.started);
  g.suggest();
  assert.equal(g.help, g.advice.next);
  assert.ok(g.manualHint && !g.nudge);
  const a = l.board.split('').findIndex((s, i) => s === l.board[i + 1] && g.pickable(i) && i % SIDE < SIDE - 1);
  assert.ok(a >= 0);
  for (let i = 0; i < 2; i++) {
    assert.equal(g.trySwap(a, a + 1), false);
    clock(g, HZ);
  }
  clock(g, 4 * HZ);
  assert.ok(g.nudge && !g.help && !g.manualHint && g.turns === 0);
  g.suggest();
  assert.ok(g.manualHint && !g.nudge);
  assert.equal(g.help, g.advice.next);
});

test('选错路后不提前剧透。已经来不及时主动求助只提示缺口，回到可行局面才继续示范', () => {
  for (const l of trips.flatMap(t => t.legs).filter(l => l.wind)) {
    const g = new Journey(l);
    const detour = g.advice.choices.find(m => 1 + advise(l, m.after).length > g.remaining);
    if (!detour) continue;
    play(g, detour);
    clock(g, HZ * 12);
    assert.ok(!g.shortfall && !g.help);
    g.suggest();
    assert.ok(g.manualHint && !g.help && g.shortfall > 0);
    assert.equal(g.shortfall, g.advice.length - g.remaining);
    assert.match(narration(g, -1), /还差\d+羽/);
    g.undo();
    assert.ok(!g.shortfall && g.remaining === l.wind);
    g.suggest();
    assert.equal(g.help, g.advice.next);
  }
});

test('用最后一羽打通出口依然等真实砂粒穿底。绕路的一手停靠，原盘借一羽可以走完', () => {
  const trip = trips.find(t => t.legs[0].wind)!;
  const l = trip.legs[0];
  function longRoute(board: string): Move[] {
    const choices = advise(l, board).choices;
    if (!choices.length) return [];
    return choices.map(m => [m, ...longRoute(m.after)]).sort((a, b) => b.length - a.length)[0];
  }
  const path = longRoute(l.board);
  assert.equal(path.length, l.wind! + 1);
  const normal = new Journey(l);
  const aided = new Journey(l, {}, 1);
  for (const m of path) {
    if (normal.playable) play(normal, m);
    play(aided, m);
  }
  assert.ok(normal.exhausted && !normal.playable && normal.advice.next);
  assert.ok(!aided.exhausted && aided.leaving && aided.remaining === 0);
  clock(normal, 5 * HZ);
  clock(aided, 5 * HZ);
  assert.ok(normal.docked && !normal.outcome && normal.dockAge > .42);
  assert.ok(aided.sand.escaped && aided.outcome && !aided.docked);
  assert.equal(grade(trip, aided.arrival), 1);
});

test('多段累计步数和道具，星数按整趟给。不同浏览器页合并时分别取最高星数与最少手数', () => {
  const parts = last.legs.map(l => solve(l));
  const best = combine(parts);
  assert.deepEqual(best.charms, [...new Set(parts.flatMap(p => p.charms!))]);
  assert.equal(grade(last, best), 3);
  const silver = { ...best, turns: best.turns + 1, charms: ['fan', 'missing'] };
  const helped = { ...best, bonus: 1, charms: ['bell'] };
  assert.equal(grade(last, silver), 2);
  assert.equal(grade(last, helped), 1);
  const a = record(empty(), last.index, silver), b = record(empty(), last.index, helped);
  const merged = mergeRescues(a, b);
  assert.deepEqual(merged.medals![last.spec.id], { turns: best.turns, stars: 2 });
  assert.deepEqual(merged.collected, ['fan', 'bell']);
  assert.equal(record(record(merged, last.index, best), last.index, helped).medals![last.spec.id].stars, 3);
});

test('中途刷新只带回已到站的整段，完成全程、关卡变更、伪造道具或损坏记录都不复用旧进度', t => {
  const session = storage(t, 'sessionStorage');
  const parts = last.legs.map(l => solve(l));
  saveStop(last, parts.slice(0, 2));
  assert.deepEqual(readStop(last), parts.slice(0, 2));
  assert.deepEqual(readStop({ ...last, spec: { ...last.spec, legs: [] } }), []);
  saveStop(last, [{ ...parts[0], charms: ['fake'] }]);
  assert.deepEqual(readStop(last), []);
  saveStop(last, [{ ...parts[0], turns: 999 }]);
  assert.deepEqual(readStop(last), []);
  const [key] = session.keys();
  session.set(key, 'not json');
  assert.deepEqual(readStop(last), []);
  saveStop(last, parts);
  assert.ok(!session.size);
});

test('从十二关存档继承偏好，拒绝无效成绩和未知道具。新成绩独立于旧数组的位置', t => {
  const local = storage(t, 'localStorage');
  local.set('plush-isle:rescue:v2', JSON.stringify({ muted: true, rescued: Array(60).fill(true) }));
  local.set('plush-isle:journeys:v3', JSON.stringify({
    medals: { [last.spec.id]: { stars: 42 } }, collected: ['kite', 'kite', 'unknown'],
  }));
  const old = readBook();
  assert.ok(old.muted && old.rescued.filter(Boolean).length === 12);
  assert.deepEqual(old.collected, ['kite']);
  assert.ok(!old.rescued[first.index] && !old.rescued[last.index]);
  const best = solve(first.legs[0]);
  writeBook(record(old, first.index, best));
  writeBook(record(old, last.index, combine(last.legs.map(l => solve(l)))));
  const result = readBook();
  assert.ok(result.rescued[first.index] && result.rescued[last.index] && result.muted);
  assert.ok(result.collected!.every(key => Object.hasOwn(items, key)));
  assert.equal(result.medals![first.spec.id].turns, best.turns);
});

test('调关前的星星、双轮照、绣扣和偏好都保留，原来更短的路线不能盖掉新版成绩', t => {
  const local = storage(t, 'localStorage');
  const key = 'plush-isle:journeys:v3';
  const ids = trips.slice(0, 24).map(t => t.spec.id);
  const medals = Object.fromEntries(ids.map(id => [id, { stars: 3, turns: 2 }]));
  local.set(key, JSON.stringify({ muted: true, medals: { ...medals, [ids[11]]: { ...medals[ids[11]], relay: true } },
    collected: ['shuttle'] }));
  const old = readBook();
  assert.ok(old.muted && old.rescued.findIndex(v => !v) === 24);
  assert.ok(old.medals![ids[11]].relay && old.medals![ids[11]].stars === 3);
  assert.equal(old.medals![ids[0]].turns, 2);
  assert.equal(old.medals![ids[9]].turns, undefined);
  const best = combine(trips[9].legs.map(l => solve(l)));
  writeBook(record(old, 9, best));
  const current = readBook();
  assert.deepEqual(current.collected, ['shuttle']);
  assert.equal(current.medals![ids[9]].turns, best.turns);
  const raw = JSON.parse(local.get(key)!);
  raw.routes[ids[9]] = '另一套盘面';
  local.set(key, JSON.stringify(raw));
  assert.equal(readBook().medals![ids[9]].turns, undefined);
  assert.equal(readBook().medals![ids[9]].stars, 3);
});

test('番外按章节解锁，任意换页不重算。双轮连动结局会保留在相册里', () => {
  const region = trips.filter(t => t.chapter === first.chapter);
  const extra = { ...first, index: trips.length, spec: { ...first.spec, id: 'append' } };
  const pages = pagesOf([...region, extra]);
  assert.equal(pages.length, 2);
  assert.equal(pages[1].shown[0], extra);
  const best: Arrival = { shortest: 3, turns: 3, relay: false };
  let book = empty();
  for (const t of region.slice(0, 9)) book = record(book, t.index, best);
  assert.ok(!keepsakes(pages[1], book).bonus);
  const before = book;
  const run = { ...best, charms: ['shuttle', 'fan'] };
  book = record(book, region[9].index, run);
  assert.deepEqual(rewardsOf(region[9], run, before, book), { charm: 'shuttle', gift: first.chapter.encore });
  const replay = record(book, region[9].index, run);
  assert.deepEqual(rewardsOf(region[9], run, book, replay), { charm: undefined, gift: undefined });
  assert.ok(keepsakes(pages[1], book).bonus);
  assert.deepEqual(keepsakes(pages[1], book), keepsakes(pages[0], book));
  const end = trips.find(t => !!t.spec.bonusOutro)!;
  const a = record(empty(), end.index, best);
  const original = pagesOf(trips)[0];
  const b = mergeRescues(a, record(empty(), end.index, { ...best, relay: true }));
  assert.ok(keepsakes(original, b).frames.length > keepsakes(original, a).frames.length);
});
