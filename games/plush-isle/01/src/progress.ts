import { trips, type Trip } from './game/levels';
import { items } from './game/items';
import { routeKey } from './stops';
import type { Arrival } from './game/flight';

export interface Medal {
  stars: number;
  turns?: number;
  relay?: boolean;
}
export interface RecordBook {
  muted: boolean;
  rescued: boolean[];
  /** 按内容 ID 存储，后续插关、调序不会串档。 */
  medals?: Record<string, Medal>;
  collected?: string[];
}

export function combine(parts: Arrival[]): Arrival {
  const sum = (key: 'turns' | 'shortest' | 'bonus') => parts.reduce((n, part) => n + (part[key] ?? 0), 0);
  return {
    turns: sum('turns'), shortest: sum('shortest'), relay: parts.some(p => p.relay),
    bonus: sum('bonus'), charms: [...new Set(parts.flatMap(part => part.charms ?? []))],
  };
}

export function grade(trip: Trip, run: Arrival) {
  if (!trip.legs.some(l => l.wind)) return 3;
  if (run.bonus) return 1;
  return run.turns === run.shortest ? 3 : 2;
}

const key = 'plush-isle:journeys:v3';
const priorKey = 'plush-isle:rescue:v2';

type Saved = Partial<RecordBook> & { routes?: Record<string, string> };

function read(id: string): Saved | null {
  try { return JSON.parse(localStorage.getItem(id) || 'null'); }
  catch { return null; }
}

function known(ids: unknown): string[] {
  return Array.isArray(ids) ? [...new Set(ids.filter(x => typeof x === 'string' && Object.hasOwn(items, x)))] : [];
}

const int = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

export function readBook(): RecordBook {
  const saved = read(key);
  const prior = read(priorKey);
  const medals: Record<string, Medal> = {};
  const rescued = trips.map(trip => {
    const { id } = trip.spec;
    const m = saved?.medals?.[id];
    // 初版和十二关版仅有位置数组。只有旧 ID 按历史关号迁移，永不占用新关卡。
    const legacy = /^rescue-(\d+)$/.exec(id);
    if (m && int(m.stars) && m.stars <= 3) {
      // 星星和纪念照属于已完成的故事，最少手数只与同一套盘面比较。
      const same = saved?.routes?.[id] === routeKey(trip) || (!saved?.routes && /^rescue-0?[123]$/.test(id));
      medals[id] = { stars: m.stars, turns: same && int(m.turns) ? m.turns : undefined, ...(m.relay === true && { relay: true }) };
    } else if (legacy && prior?.rescued?.[Number(legacy[1]) - 1] === true) medals[id] = { stars: 3 };
    return !!medals[id];
  });
  return {
    muted: (saved?.muted ?? prior?.muted ?? read('plush-isle:v1')?.muted) === true,
    rescued, medals, collected: known(saved?.collected),
  };
}

function better(a?: Medal, b?: Medal): Medal {
  const turns = Math.min(a?.turns ?? Infinity, b?.turns ?? Infinity);
  return { stars: Math.max(a?.stars ?? 0, b?.stars ?? 0), turns: Number.isFinite(turns) ? turns : undefined, ...((a?.relay || b?.relay) && { relay: true }) };
}

export function record(old: RecordBook, index: number, run?: Arrival): RecordBook {
  const trip = trips[index];
  if (!Number.isInteger(index) || !trip || (old.rescued[index] && !run)) return old;
  const rescued = [...old.rescued];
  rescued[index] = true;
  if (!run && !old.medals) return { ...old, rescued };
  const { id } = trip.spec;
  const next: Medal = { stars: run ? grade(trip, run) : 3, turns: run?.turns, relay: run?.relay };
  return {
    ...old, rescued,
    medals: { ...old.medals, [id]: better(old.medals?.[id], next) },
    collected: known([...(old.collected ?? []), ...(run?.charms ?? [])]),
  };
}

/** 同一关可在两个页面重玩。星数和最短手数分别取最好成绩。 */
export function mergeRescues(current: RecordBook, other: RecordBook): RecordBook {
  const rescued = current.rescued.map((yes, i) => yes || !!other.rescued[i]);
  const same = rescued.every((yes, i) => yes === current.rescued[i]);
  if (!current.medals && !other.medals) return same ? current : { ...current, rescued };
  const medals: Record<string, Medal> = {};
  for (const { index, spec: { id } } of trips) if (rescued[index]) {
    const medal = better(current.medals?.[id], other.medals?.[id]);
    medals[id] = medal.stars ? medal : { stars: 3 };
  }
  const collected = known([...(current.collected ?? []), ...(other.collected ?? [])]);
  if (same && current.medals && current.collected?.length === collected.length && Object.entries(medals).every(([id, medal]) =>
    medal.stars === current.medals?.[id]?.stars && medal.turns === current.medals[id].turns && medal.relay === current.medals[id].relay)) return current;
  return { ...current, rescued, medals, collected };
}

export function writeBook(value: RecordBook) {
  const merged = mergeRescues(value, readBook());
  const { muted, medals, collected } = merged;
  const routes = Object.fromEntries(trips.filter(t => medals?.[t.spec.id]?.turns)
    .map(t => [t.spec.id, routeKey(t)]));
  try { localStorage.setItem(key, JSON.stringify({ muted, medals, collected, routes })); }
  catch { /* 禁用存储时仍可在内存完成旅程。 */ }
  return merged;
}

export function watchBook(update: (book: RecordBook) => void) {
  function changed(e: StorageEvent) {
    if ((e.key === key || e.key === priorKey) && e.newValue) update(readBook());
  }
  window.addEventListener('storage', changed);
  return () => window.removeEventListener('storage', changed);
}
