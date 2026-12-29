import { adjacent, col, COUNT, isPatch, row, SIDE, swappedCell, type Board, type Move } from './board';
import { cascade, fallChoices, fallExchange, stableStart, type Regroup, type Turn, type Wave } from './fall';
import { swapPins, type Pin } from './items';
import type { Flight } from './levels';

export interface Bow { cell: number; layers: number }
export interface Goals { need: number; bows: Bow[] }
export interface Position {
  board: Board;
  pins: readonly Pin[];
  goals: Goals;
}

export function firstGoals(level: Flight): Goals {
  return {
    need: level.pocket?.collect?.[1] ?? 0,
    bows: (level.pocket?.bows ?? []).map(([code, layers]) => ({
      cell: (level.top + Math.floor(code / 10) - 1) * SIDE + level.left + code % 10 - 1, layers,
    })),
  };
}

export const unlocked = (g: Goals) => g.need === 0 && !g.bows.length;

// 每个出口的上方有一颗重星。两边分流时两条中缝各自承接一颗，不让砂抄另一条缝的近路。
export function clearTo(level: Flight, board: Board, cell: number) {
  for (let i = cell; i >= level.top * SIDE; i -= SIDE) if (board[i] !== '.') return false;
  return true;
}

export function ready(level: Flight, state: Position) {
  return unlocked(state.goals) && level.winches.every(w => clearTo(level, state.board, w.scoop)) &&
    level.mouths.some(x => clearTo(level, state.board, COUNT - SIDE + x));
}

/** 颜色按交换后的绣片计数。蝴蝶结跟随承载它的绣片，连锁中每一轮都可以拆一层。 */
function afterWave(level: Flight, before: Board, goals: Goals, wave: Wave): Goals {
  const { a, b, cleared } = wave.match;
  const target = level.pocket!.collect?.[0];
  let need = goals.need;
  if (need) for (const i of cleared) {
    if (before[swappedCell(i, a, b)] === target && --need === 0) break;
  }
  const bows: Bow[] = [];
  for (const bow of goals.bows) {
    const cell = swappedCell(bow.cell, a, b);
    if (cleared.includes(cell)) continue;
    const layers = bow.layers - Number(cleared.some(i => adjacent(cell, i)));
    if (layers) bows.push({ cell: cell + wave.shift[cell], layers });
  }
  return { need, bows };
}

export function hasExchange(board: Board) {
  for (let i = 0; i < COUNT; i++) {
    if (isPatch(board[i]) && (fallExchange([], board, i, i + 1, true) || fallExchange([], board, i, i + SIDE, true))) return true;
  }
  return false;
}

/** 只在整盘没有合法交换时拨片。优先就近调色，不变更开口、目标、机关和步数。 */
function regroup(level: Flight, board: Board): Regroup | undefined {
  const cells = Array.from(board, (_, i) => i).filter(i => isPatch(board[i]));
  for (const near of [true, false]) {
    for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) {
      const a = cells[i], b = cells[j];
      if (adjacent(a, b) !== near || board[a] === board[b]) continue;
      const grid = board.split('');
      [grid[a], grid[b]] = [grid[b], grid[a]];
      const next = grid.join('');
      if (stableStart(next, level.pocket!.flow) && hasExchange(next)) return { a, b, board: next };
    }
  }
}

export interface PocketTurn extends Turn, Position {
  goalsByWave: Goals[];
  connected: boolean;
}

export function playPocket(level: Flight, state: Position, m: Move, mayShuffle = true): PocketTurn {
  const waves = cascade(state.pins, m, level.pocket!.flow);
  const end = waves.at(-1)!;
  let { board, goals } = state;
  const goalsByWave: Goals[] = [];
  for (const w of waves) {
    goals = afterWave(level, board, goals, w);
    goalsByWave.push(goals);
    board = w.board;
  }
  let pins = end.pins;
  const connected = ready(level, { board, pins, goals });
  const shuffle = mayShuffle && !connected && !hasExchange(board) ? regroup(level, board) : undefined;
  if (shuffle) {
    const { a, b } = shuffle;
    pins = swapPins(pins, board, a, b);
    goals = { ...goals, bows: goals.bows.map(bow => ({ ...bow, cell: swappedCell(bow.cell, a, b) })) };
  }
  return { waves, shuffle, board: shuffle?.board ?? board, pins, goals, goalsByWave, connected };
}

// 每个交换用较小的端点和横竖一位表示，正划与反划指向同一条边。
export function action(a: number, b: number) {
  return 2 * Math.min(a, b) + Number(Math.abs(b - a) === SIDE);
}
export function editorCode(level: Flight, i: number) {
  return (row(i) - level.top + 1) * 10 + col(i) - level.left + 1;
}
export const options = (p: Position) => fallChoices(p.pins, p.board, true);
