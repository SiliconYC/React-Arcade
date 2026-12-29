import { adjacent, col, COUNT, isColor, isPatch, row, SIDE, swappedCell, type Board, type Move, type Sweep } from './board';
import { routeOpen } from './hardware';
import type { Flow } from './spec';
import type { Flight } from './levels';
import { placePin, powered, swapPins, type Pin } from './items';

/** 一轮先拆，再压实，再找下一组。求解、撤回和实机共享这张落点表。 */
export interface Wave {
  match: Move;
  board: Board;
  pins: readonly Pin[];
  distance: number[];
  shift: number[];
  farthest: number;
}

interface Shape {
  from: number;
  to: number;
  shape: Sweep['shape'];
}

function groups(board: Board, full = false) {
  const cells = new Set<number>();
  const shapes: Shape[] = [];
  const horizontal = full ? new Set<number>() : undefined;
  for (let i = 0; i < COUNT; i++) {
    const patch = board[i];
    if (!isColor(patch)) continue;
    for (const step of [1, SIDE]) {
      if (adjacent(i, i - step) && board[i - step] === patch) continue;
      let end = i;
      while (adjacent(end, end + step) && board[end + step] === patch) end += step;
      if (end < i + 2 * step) continue;
      for (let k = i; k <= end; k += step) {
        cells.add(k);
        if (step === 1) horizontal?.add(k);
      }
      if (full && end >= i + 4 * step) shapes.push({ from: i, to: end, shape: 'prism' });
      else if (end >= i + 3 * step) shapes.push({ from: i, to: end, shape: step === 1 ? 'row' : 'column' });
    }
    if (col(i) + 1 >= SIDE || board[i + 1] !== patch || board[i + SIDE] !== patch ||
      board[i + SIDE + 1] !== patch) continue;
    for (const k of [i, i + 1, i + SIDE, i + SIDE + 1]) cells.add(k);
    shapes.push({ from: i, to: i + SIDE + 1, shape: 'square' });
  }
  // 所有横线统计完再找交点，不能让遍历方向影响 L 形、T 形和十字形。
  if (horizontal) for (const k of horizontal) {
    const c = board[k];
    if ((board[k - SIDE] === c && (board[k - SIDE * 2] === c || board[k + SIDE] === c)) ||
        (board[k + SIDE] === c && board[k + SIDE * 2] === c)) shapes.push({ from: k, to: k, shape: 'puff' });
  }
  return { cells, shapes };
}

/** 田字布星优先拆正下方剩余绣片较少的那一列，平手取左。只瞄准袋底，绝不随机改盘。 */
function starTarget(start: number, grid: string[]) {
  let target = -1, least = Infinity;
  for (const x of [col(start), col(start) + 1]) {
    let count = 0, bottom = -1;
    for (let i = x; i < COUNT; i += SIDE) {
      if (!isPatch(grid[i])) continue;
      bottom = i;
      count++;
    }
    if (count && count < least) { least = count; target = bottom; }
  }
  return target;
}

function sweep(shape: Shape, grid: string[], color: string): Sweep {
  const extra: number[] = [];
  const { from, to } = shape;
  if (shape.shape === 'prism') {
    for (let i = 0; i < grid.length; i++) if (grid[i] === color) extra.push(i);
    return { ...shape, extra };
  }
  if (shape.shape === 'puff') {
    for (let r = -1; r <= 1; r++) for (let x = -1; x <= 1; x++) {
      const i = from + r * SIDE + x;
      if (Math.abs(col(i) - col(from)) <= 1 && isPatch(grid[i])) extra.push(i);
    }
    return { ...shape, extra };
  }
  if (shape.shape === 'square') {
    const hit = starTarget(from, grid);
    if (hit >= 0) extra.push(hit);
    return { ...shape, extra };
  }
  const step = shape.shape === 'row' ? 1 : SIDE;
  let first = from, last = to;
  while (adjacent(first, first - step) && grid[first - step] !== '#') first -= step;
  while (adjacent(last, last + step) && grid[last + step] !== '#') last += step;
  for (let i = first; i <= last; i += step) if (isPatch(grid[i])) extra.push(i);
  return { ...shape, from: first, to: last, extra };
}

/** 开局和每次停稳后都不留现成组合。连消只检查落稳盘，不能在绣片途中擦肩时触发。 */
function match(pins: readonly Pin[], board: Board, a = -1, b = -1, full = false): Move | null {
  const grid = board.split('');
  if (a >= 0) [grid[a], grid[b]] = [grid[b], grid[a]];
  const swapped = a < 0 ? board : grid.join('');
  const { cells, shapes } = groups(swapped, full);
  // 独立绣片只在主动换位的目的地引爆。自然落下不引爆，其他效果命中则照常传递。
  if (full && a >= 0) {
    if (swapped[a] === 'B') cells.add(a);
    if (swapped[b] === 'B') cells.add(b);
  }
  if (!cells.size || (a >= 0 && !cells.has(a) && !cells.has(b))) return null;
  const cleared = [...cells];
  for (const i of cleared) grid[i] = '.';
  const sweeps = shapes.map(shape => {
    const effect = sweep(shape, grid, swapped[shape.from]);
    for (const i of effect.extra) { grid[i] = '.'; cleared.push(i); }
    return effect;
  });
  return powered(full ? swapPins(pins, board, a, b) : pins, board,
    { a, b, cleared, after: grid.join(''), sweeps: sweeps.length ? sweeps : undefined });
}

// 两个端点中至少一个必须成线或成方。只在确实有消除时分配整张棋盘。
function fits(board: Board, i: number, from: number) {
  const c = board[from];
  for (const d of [1, SIDE]) {
    const before = i - d !== from && board[i - d] === c;
    const after = i + d !== from && board[i + d] === c;
    if ((before && after) || (before && board[i - 2 * d] === c) || (after && board[i + 2 * d] === c)) return true;
  }
  for (const d of [-1, 1]) if (i + d !== from && board[i + d] === c) {
    for (const y of [-SIDE, SIDE]) if (i + y !== from && board[i + y] === c && board[i + d + y] === c) return true;
  }
  return false;
}

export function fallExchange(pins: readonly Pin[], board: Board, a: number, b: number, full = false) {
  if (!adjacent(a, b) || !isPatch(board[a]) || !isPatch(board[b]) || board[a] === board[b]) return null;
  const bloom = full && (board[a] === 'B' || board[b] === 'B');
  return bloom || fits(board, a, b) || fits(board, b, a) ? match(pins, board, a, b, full) : null;
}

export function fallChoices(pins: readonly Pin[], board: Board, full = false) {
  const choices: Move[] = [];
  for (let i = 0; i < COUNT; i++) {
    if (!isPatch(board[i])) continue;
    for (const j of [i + 1, i + SIDE]) {
      const m = fallExchange(pins, board, i, j, full);
      if (m) choices.push(m);
    }
  }
  return choices;
}

/** 每排或每列向布边收拢，分流时左右半盘独立。空位留给砂，绝不补新块。 */
export function pack(board: Board, flow: Flow = 'down') {
  const grid = board.split('');
  const distance = Array<number>(COUNT).fill(0);
  const shift = Array<number>(COUNT).fill(0);
  let farthest = 0;
  function sweepLine(start: number, step: number, length: number) {
    let dest = start;
    for (let k = 0, i = start; k < length; k++, i += step) {
      if (board[i] === '#') { dest = i + step; continue; }
      if (!isPatch(board[i])) continue;
      if (dest !== i) {
        grid[i] = '.';
        grid[dest] = board[i];
        shift[i] = dest - i;
        distance[i] = (i - dest) / step;
        farthest = Math.max(farthest, distance[i]);
      }
      dest += step;
    }
  }
  for (let lane = 0; lane < SIDE; lane++) {
    const r = lane * SIDE;
    if (flow === 'down') sweepLine(COUNT - SIDE + lane, -SIDE, SIDE);
    else if (flow === 'left') sweepLine(r, 1, SIDE);
    else if (flow === 'right') sweepLine(r + SIDE - 1, -1, SIDE);
    else {
      // 偶数列居中时左侧墙比右侧少一格，分界线在第 floor(SIDE / 2) 格前。
      const center = Math.floor(SIDE / 2);
      sweepLine(r, 1, center);
      sweepLine(r + SIDE - 1, -1, SIDE - center);
    }
  }
  return { board: grid.join(''), distance, shift, farthest };
}

export const stableStart = (board: Board, flow: Flow = 'down') => !groups(board).cells.size && !pack(board, flow).farthest;

export function cascade(pins: readonly Pin[], first: Move, flow?: Flow): Wave[] {
  const waves: Wave[] = [];
  let current: Move | null = first;
  while (current) {
    const { after } = current;
    const packed = pack(after, flow);
    // 先交换、再消除、最后随余下的绣片压实。旧版对照盘没有 flow，保留旧规则。
    const { a, b } = current;
    pins = pins.flatMap(p => {
      const cell = flow ? swappedCell(p.cell, a, b) : p.cell;
      if (!isPatch(after[cell])) return [];
      const dest = cell + packed.shift[cell];
      return dest === p.cell ? p : placePin(p.item, dest, packed.board);
    });
    waves.push({ match: current, pins, ...packed });
    current = packed.farthest ? match(pins, packed.board, -1, -1, !!flow) : null;
  }
  return waves;
}

export interface Regroup { a: number; b: number; board: Board }

/** 无组合或每一手都会立即断路时，让风拨动相邻两片。选一个落定后不自消、下一手可通的排法。
 * 只交换原有颜色，不挪机关、不改变任何砂粒、空位或手数。 */
function regroup(level: Flight, board: Board, pins: readonly Pin[]): Regroup | undefined {
  if (routeOpen(level, board)) return;
  // 尚能走到下一盘或直接通关就交回玩家。即使只剩一羽也不替人纠正绕路。
  const possible = fallChoices(pins, board).some(m => {
    const end = cascade(pins, m).at(-1)!;
    return routeOpen(level, end.board) || fallChoices(end.pins, end.board).length > 0;
  });
  if (possible) return;
  for (let a = 0; a < COUNT; a++) {
    if (!isPatch(board[a])) continue;
    for (const b of [a + 1, a + SIDE]) {
      if (!adjacent(a, b) || !isPatch(board[b]) || board[a] === board[b]) continue;
      const grid = board.split('');
      [grid[a], grid[b]] = [grid[b], grid[a]];
      const next = grid.join('');
      if (groups(next).cells.size) continue;
      if (fallChoices(pins, next).some(m => routeOpen(level, cascade(pins, m).at(-1)!.board)))
        return { a, b, board: next };
    }
  }
}

/** 计算一手的完整结果。求解器只访问落稳的局面，动画则按 waves 逐轮播放。 */
export function settle(level: Flight, pins: readonly Pin[], first: Move, allowRegroup = true) {
  const waves = cascade(pins, first);
  const end = waves.at(-1)!;
  const shuffle = allowRegroup ? regroup(level, end.board, end.pins) : undefined;
  return { waves, shuffle, board: shuffle?.board ?? end.board, pins: end.pins };
}

export type Turn = ReturnType<typeof settle>;
