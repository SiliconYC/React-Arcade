// 固定步长给九排八列的绣片、上方储砂层和边缘碰撞留空。显示尺寸由每段决定。
export const SIDE = 11;
export const COUNT = SIDE * SIDE;
export type Color = 'H' | 'L' | 'F' | 'P' | 'M' | 'C';
export type Patch = Color | 'B';
export const isColor = (slot: string): slot is Color => slot === 'H' || slot === 'L' || slot === 'F' || slot === 'P' || slot === 'M' || slot === 'C';
// 繁星花占据一格，能托住砂、被交换和下落，但没有可配对的底色。
export const isPatch = (slot: string): slot is Patch => slot === 'B' || isColor(slot);
/** 交换是自身的逆映射。可从原位找落点，也可从命中格反查原绣片。 */
export const swappedCell = (i: number, a: number, b: number) => i === a ? b : i === b ? a : i;
export type Board = string;
/** 试盘中每个特殊形状指向的格子。from 为方块左上角或直线起点。 */
export interface Sweep {
  shape: 'square' | 'row' | 'column' | 'puff' | 'prism';
  from: number;
  to: number;
  extra: number[];
}
export interface Move {
  a: number;
  b: number;
  cleared: number[];
  after: Board;
  sweeps?: Sweep[];
  fired?: { cell: number; item: string; extra: number[] }[];
}

export const row = (i: number) => Math.floor(i / SIDE);
export const col = (i: number) => i % SIDE;
export const inside = (i: number) => Number.isInteger(i) && i >= 0 && i < COUNT;
export function adjacent(a: number, b: number) {
  return inside(a) && inside(b) && Math.abs(row(a) - row(b)) + Math.abs(col(a) - col(b)) === 1;
}

// 绣片固定在布上，只有换过位置的两枚可能形成新连线。十字交点只弹出一次。
function runs(board: Board, i: number, group: Set<number>) {
  for (const step of [1, SIDE]) {
    let lo = i, hi = i;
    while (adjacent(lo, lo - step) && board[lo - step] === board[i]) lo -= step;
    while (adjacent(hi, hi + step) && board[hi + step] === board[i]) hi += step;
    if (hi - lo >= 2 * step) for (let j = lo; j <= hi; j += step) group.add(j);
  }
}

export function move(board: Board, a: number, b: number): Move | null {
  if (!adjacent(a, b) || !isPatch(board[a]) || !isPatch(board[b]) || board[a] === board[b]) return null;
  const tiles = board.split('');
  [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
  const swapped = tiles.join('');
  const group = new Set<number>();
  runs(swapped, a, group);
  runs(swapped, b, group);
  if (!group.size) return null;
  const cleared = [...group];
  for (const i of cleared) tiles[i] = '.';
  return { a, b, cleared, after: tiles.join('') };
}

export function moves(board: Board) {
  const list: Move[] = [];
  for (let i = 0; i < COUNT; ++i) {
    if (!isPatch(board[i])) continue;
    for (const d of [1, SIDE]) {
      const next = move(board, i, i + d);
      if (next) list.push(next);
    }
  }
  return list;
}

export function validateBoard(board: Board) {
  if (board.length !== COUNT || /[^HFLPMCB.#]/.test(board)) return false;
  const match = new Set<number>();
  for (let i = 0; i < COUNT; i++) if (isColor(board[i])) runs(board, i, match);
  return match.size === 0;
}

// 从下摆反推每格砂能否沿着相连的空格滚出去。用于路线提示，不参与真实的排砂计分。
export function drains(board: Board, outlets: readonly number[]) {
  const mask = new Uint8Array(COUNT);
  for (let r = SIDE - 1; r >= 0; --r) {
    const start = r * SIDE;
    for (let c = 0; c < SIDE; c++) {
      const i = start + c;
      if (board[i] !== '.' || !(r === SIDE - 1 ? outlets.includes(c) : mask[i + SIDE])) continue;
      for (let j = i; j >= start && board[j] === '.'; j--) mask[j] = 1;
      for (let j = i + 1; j < start + SIDE && board[j] === '.'; j++) mask[j] = 1;
    }
  }
  return mask;
}
