import catalogue from '../data/items.json' with { type: 'json' };
import { col, isPatch, move, moves, row, SIDE, swappedCell, type Board, type Move } from './board';
import type { Flight } from './levels';

export interface Item {
  name: string;
  icon: number;
  note: string;
  pattern?: string[];
  target?: 'bottom' | 'twins' | 'row' | 'above';
}

export type ItemId = keyof typeof catalogue;
export const items = catalogue as Record<string, Item>;
export const isItemId = (id: string): id is ItemId => Object.hasOwn(catalogue, id);
export interface Pin {
  cell: number;
  item: string;
  /** 绣样按当前位置裁到布袋边界，换位和下落后更新。吸铁石在触发时按载体颜色找目标。 */
  stencil: number[];
}

export function placePin(item: string, cell: number, board: Board): Pin {
  if (!Object.hasOwn(items, item)) throw new Error('未知道具 ' + item);
  const { pattern, target } = items[item];
  const stencil: number[] = [];
  if (target === 'row' || target === 'above') {
    // 绣线沿整排或整段上方展开，不受旧五列图样长度限制。
    const step = target === 'row' ? 1 : SIDE;
    const start = target === 'row' ? row(cell) * SIDE : col(cell);
    const end = target === 'row' ? start + SIDE : cell;
    for (let i = start; i < end; i += step) if (i !== cell && isPatch(board[i])) stencil.push(i);
  } else if (pattern) {
    const y = pattern.length >> 1, x = pattern[0].length >> 1;
    if (pattern.length % 2 !== 1 || pattern[0].length % 2 !== 1 ||
      pattern[y][x] !== '@' || pattern.some(r => r.length !== pattern[0].length || /[^+@.]/.test(r)) ||
      pattern.join('').split('@').length !== 2) throw new Error('绣样需为奇数行列，中心为 @ ' + item);
    pattern.forEach((line, r) => {
      for (let c = 0; c < line.length; c++) {
        const column = col(cell) + c - x;
        const index = (row(cell) + r - y) * SIDE + column;
        if (line[c] === '+' && column >= 0 && column < SIDE && isPatch(board[index])) stencil.push(index);
      }
    });
  } else if (target === 'bottom') {
    for (let r = SIDE - 2; r < SIDE; r++) {
      const i = r * SIDE + col(cell);
      if (isPatch(board[i]) && i !== cell) stencil.push(i);
    }
  } else if (target !== 'twins') throw new Error('缺少绣样或寻路方式 ' + item);
  return { item, cell, stencil };
}

function impact(pin: Pin, color: string, remaining: string[]) {
  if (items[pin.item].target !== 'twins') return pin.stencil;
  const dist = (i: number) => Math.abs(row(i) - row(pin.cell)) + Math.abs(col(i) - col(pin.cell));
  const twins: number[] = [];
  for (let i = 0; i < remaining.length; i++) if (remaining[i] === color) twins.push(i);
  return twins.sort((i, j) => dist(i) - dist(j) || i - j).slice(0, 2);
}

/** 主线先把绣扣随绣片移到新位置。换位不改变占用情况，范围按新中心重算。 */
export function swapPins(pins: readonly Pin[], board: Board, a: number, b: number): readonly Pin[] {
  if (a < 0 || !pins.some(p => p.cell === a || p.cell === b)) return pins;
  return pins.map(p => {
    const cell = swappedCell(p.cell, a, b);
    return cell === p.cell ? p : placePin(p.item, cell, board);
  });
}

/** pins 已经位于结算位置，board 是换位前的颜色。旧固定盘传原扣座。
 * 同一格只剪一次，后续命中不会重复激活。 */
export function powered(pins: readonly Pin[], board: Board, base: Move): Move {
  if (!pins.length || !pins.some(p => base.cleared.includes(p.cell))) return base;
  const { a, b } = base;
  const after = base.after.split('');
  const fired: NonNullable<Move['fired']> = [];
  const cleared = base.cleared.slice();
  for (let round = 0; round < pins.length; round++) {
    const before = fired.length;
    for (const pin of pins) {
      const { cell, item } = pin;
      if (!cleared.includes(cell) || fired.some(f => f.cell === cell)) continue;
      const color = board[swappedCell(cell, a, b)];
      const extra = impact(pin, color, after).filter(i => isPatch(after[i]));
      for (const i of extra) after[i] = '.';
      fired.push({ cell, item, extra });
      cleared.push(...extra);
    }
    if (before === fired.length) break;
  }
  return { ...base, cleared, after: after.join(''), fired };
}

export function exchange(level: Flight, board: Board, a: number, b: number) {
  const base = move(board, a, b);
  return base && powered(level.pins, board, base);
}

export function branches(level: Flight, board: Board) {
  return moves(board).map(m => powered(level.pins, board, m));
}
