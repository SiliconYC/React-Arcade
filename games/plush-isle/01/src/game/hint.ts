import { SIDE, adjacent, drains, type Board, type Move } from './board';
import type { Flight } from './levels';
import { branches, type Pin } from './items';
import { fallChoices, settle } from './fall';
import { action, firstGoals, ready, type Goals } from './pocket';
import { routeOpen } from './hardware';

export interface Advice {
  /** 已经有完整砂路时只等真实砂粒穿底，不再建议多走一步。 */
  connected: boolean;
  length: number;
  choices: Move[];
  next?: Move;
}

const cache = new WeakMap<Flight, Map<Board, Advice>>();

// 演示时让会参与消除的绣片滑进缺口。反向交换同一对绣片也有效。
function towardLine(m: Move): Move {
  return m.cleared.includes(m.b) ? m : { ...m, a: m.b, b: m.a };
}

export function follow(level: Flight, cursor: number, move: Move) {
  // -1 到达终点，-2 在验证过的最长风程内走不到。不能把当前盘误接到开局的路线。
  const line = level.chart?.[cursor];
  const id = action(move.a, move.b);
  if (line) for (let i = 1; i < line.length; i += 2) if (line[i] === id) return line[i + 1];
  return -2;
}

export function guide(level: Flight, board: Board, pins: readonly Pin[], goals: Goals, cursor: number): Advice {
  if (ready(level, { board, pins, goals })) return { connected: true, choices: [], length: 0 };
  const line = level.chart?.[cursor];
  const choices = fallChoices(pins, board, true).map(m => {
    // 两种划法等价。演示优先从真正携带能力的那枚起手，别让玩家以为是空格触发。
    const reverse = () => ({ ...m, a: m.b, b: m.a });
    if (board[m.a] === 'B') return m;
    if (board[m.b] === 'B') return reverse();
    if (m.fired?.some(f => f.cell === m.b)) return m;
    if (m.fired?.some(f => f.cell === m.a)) return reverse();
    return towardLine(m);
  });
  const next = line && choices.find(m => action(m.a, m.b) === line[1]);
  return { connected: false, choices, next, length: line?.[0] ?? Infinity };
}

/** 对照版在内存中求解小盘。正式关用离线生成的路线，避免穷举阻塞首帧。 */
export function advise(level: Flight, board: Board, recent?: readonly number[], pins: readonly Pin[] = level.pins): Advice {
  if (level.pocket) return guide(level, board, pins, firstGoals(level), board === level.board ? 0 : -2);
  let table = cache.get(level);
  if (!table) cache.set(level, table = new Map());
  function visit(state: Board, active: readonly Pin[]): Advice {
    const key = level.falling ? state + active.map(p => p.item + ':' + p.cell).join(',') : state;
    const prior = table!.get(key);
    if (prior) return prior;
    const connected = level.route ? routeOpen(level, state) : drains(state, level.mouths).subarray(0, SIDE).some(Boolean);
    const choices = connected ? [] : (level.falling ? fallChoices(active, state) : branches(level, state)).map(towardLine);
    const result: Advice = { connected, choices, length: connected ? 0 : Infinity };
    let priority = Infinity;
    for (const m of choices) {
      const end = level.falling ? settle(level, active, m) : undefined;
      const length = 1 + visit(end?.board ?? m.after, end?.pins ?? active).length;
      if (!Number.isFinite(length)) continue;
      const rank = level.preferred.findIndex(pair => pair.includes(m.a) && pair.includes(m.b));
      const score = rank < 0 ? Infinity : rank;
      if (length < result.length || (score < priority && length === result.length)) {
        priority = score;
        result.next = m;
        result.length = length;
      }
    }
    table!.set(key, result);
    return result;
  }
  const advice = visit(board, pins);
  if (level.falling || !level.route || !recent || !advice.next || advice.choices.length < 2) return advice;
  // 两条路一样短时，优先把刚才开的半截槽接完。缓存只保存与走法无关的结果。
  const joins = (move: Move) => move.cleared.filter(i => recent.some(j => adjacent(i, j))).length;
  let next = advice.next;
  for (const m of advice.choices) {
    if (visit(m.after, pins).length + 1 === advice.length && joins(m) > joins(next)) next = m;
  }
  return { ...advice, next };
}
