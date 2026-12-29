import type { Arrival } from './game/flight';
import { advise } from './game/hint';
import type { Trip } from './game/levels';

/** 中途靠站按标签页保存。重玩、读档均只恢复已经出砂的整段，避免恢复半空的粒子。
 * 关卡配置改动时旧行程自动失效，不把旧奖励带到新棋盘。 */
const key = (trip: Trip) => 'plush-isle:stop:' + trip.spec.id;
export const routeKey = (trip: Trip) => (trip.legs.some(l => l.pocket && (l.pins.length || l.pocket.bows?.length)) ?
  'carried-1:' : '') + JSON.stringify(trip.spec.legs);

export function saveStop(trip: Trip, parts: Arrival[]) {
  try {
    if (!parts.length || parts.length >= trip.legs.length) sessionStorage.removeItem(key(trip));
    else sessionStorage.setItem(key(trip), JSON.stringify({ legs: routeKey(trip), parts }));
  } catch { /* 内存中仍会保留当前局的靠站位置。 */ }
}

export function readStop(trip: Trip): Arrival[] {
  if (trip.legs.length === 1) return [];
  try {
    const data = JSON.parse(sessionStorage.getItem(key(trip)) || 'null');
    const parts = data?.parts;
    if (data?.legs !== routeKey(trip) || !Array.isArray(parts) || parts.length >= trip.legs.length) return [];
    if (!parts.every((p: Arrival, k) => {
      const l = trip.legs[k];
      return p && p.shortest === advise(l, l.board).length && Number.isInteger(p.turns) && p.turns >= p.shortest &&
        Number.isInteger(p.bonus) && p.bonus! >= 0 && p.bonus! <= (l.pocket ? 1 : l.height * l.width) &&
        p.turns <= (l.wind ?? Infinity) + p.bonus! && Array.isArray(p.charms) &&
        p.charms.every(name => l.pins.some(pin => pin.item === name));
    })) return [];
    return parts;
  } catch { return []; }
}
