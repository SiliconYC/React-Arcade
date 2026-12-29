import { COUNT, SIDE, col, isPatch, row, swappedCell, type Board, type Color, type Move, type Patch } from './board';
import { fallExchange } from './fall';
import { placePin, type ItemId } from './items';
import type { Lesson, Relay, Topic } from './lessons';

export type ExampleId = Exclude<Topic, 'combo:relay' | 'shape:puff'>;
interface Pattern {
  /** 与关卡编辑器相同，左上角是 11。run 是换位后的连线，其余格由正式规则判定。 */
  from: number; to: number; run: number[];
  size?: number; holes?: number[]; same?: number[];
}

const across: Pattern = { from: 23, to: 33, run: [32, 33, 34] };
const end: Pattern = { ...across, run: [31, 32, 33] };
const patterns: Record<ExampleId, Pattern> = {
  'shape:square': { from: 34, to: 33, run: [22, 23, 32, 33], holes: [13] },
  'shape:row': { from: 23, to: 33, run: [32, 33, 34, 35], size: 6 },
  'shape:column': { from: 32, to: 33, run: [23, 33, 43, 53], size: 6 },
  'shape:prism': { from: 23, to: 33, run: [31, 32, 33, 34, 35], same: [11, 15, 52, 55] },
  // 横梭用竖三连，向下打的针用横三连，尽量让额外效果落在三连以外。
  'item:shuttle': { from: 34, to: 33, run: [23, 33, 43] },
  'item:dart': across,
  'item:kite': end,
  'item:fan': across,
  'item:anchor': { from: 13, to: 23, run: [22, 23, 24] },
  'item:shell': end,
  'item:frost': across,
  'item:bell': across,
  // 距离分别为 1、3、4。最远一枚要留在盘上。
  'item:horseshoe': { ...across, same: [43, 52, 15] },
  'item:rocket': { from: 33, to: 43, run: [42, 43, 44] },
  'item:prism': { from: 32, to: 33, run: [33, 43, 53] },
  'item:bloom': { from: 23, to: 33, run: [33] },
};
const colors: Color[] = ['L', 'H', 'P', 'F', 'M', 'C'];
const defaults: Partial<Record<ExampleId, Color>> = {
  'shape:row': 'H', 'shape:column': 'L', 'shape:prism': 'M', 'item:shuttle': 'L',
  'item:fan': 'M', 'item:horseshoe': 'H', 'item:bell': 'P', 'item:shell': 'C',
  'item:prism': 'P', 'item:anchor': 'L', 'item:rocket': 'H',
};
export const demoColor = (id: ExampleId) => defaults[id] ?? 'F';

export type Point = { x: number; y: number };
export type Tile = Point & { cell: number; kind: Patch };
type Impact = NonNullable<Move['fired']>[number];
export interface Swatch {
  id: ExampleId | 'combo:relay';
  size: number;
  tiles: Tile[];
  at: (cell: number) => Point;
  run: number[];
  /** 教学动画使用消除后的坐标，交换前的位置由 from/to 反推。 */
  from: number;
  to: number;
  extra: number[];
  overlap?: number[];
  pin?: Impact;
  next?: Impact;
}

function cloth(board: Board, left: number, top: number, size: number) {
  const at = (i: number) => ({ x: col(i) - left - (size - 1) / 2, y: row(i) - top - (size - 1) / 2 });
  const tiles: Tile[] = [];
  for (let cell = 0; cell < COUNT; cell++) {
    const kind = board[cell];
    if (isPatch(kind)) tiles.push({ ...at(cell), cell, kind });
  }
  return { at, tiles, size };
}

/** 仅布置换位前的绣片。范围、寻色、边界和布星落点一律用主线结算器，不另抄一套规则。 */
export function sampleMove(id: ExampleId, color = demoColor(id), vertical = false) {
  const pattern = patterns[id];
  const { size = 5, holes = [], same = [] } = pattern;
  const flip = vertical && id === 'shape:prism';
  const top = SIDE - size;
  const left = Math.floor((SIDE - size) / 2);
  const cell = (pos: number) => {
    const y = Math.floor(pos / 10) - 1, x = pos % 10 - 1;
    return (top + (flip ? x : y)) * SIDE + left + (flip ? y : x);
  };
  const grid = Array<string>(COUNT).fill('#');
  const palette = colors.filter(c => c !== color);
  for (let y = 1; y <= size; y++) for (let x = 1; x <= size; x++) {
    const n = y * 10 + x;
    grid[cell(n)] = holes.includes(n) ? '.' : palette[(x + 2 * y) % palette.length];
  }
  const from = cell(pattern.from), to = cell(pattern.to);
  const run = pattern.run.map(cell);
  for (const i of [...run, ...same.map(cell)]) grid[i === to ? from : i] = id === 'item:bloom' ? 'B' : color;
  const board = grid.join('');
  const pins = id.startsWith('item:') ? [placePin(id.slice(5), from, board)] : [];
  const match = fallExchange(pins, board, from, to, true);
  if (!match) throw new Error('无法演示 ' + id);
  const pin = match.fired?.[0];
  const extra = pin?.extra ?? match.sweeps?.[0]?.extra ?? [];
  const swapped = grid.map((_, i) => board[swappedCell(i, from, to)]).join('');
  // 纸风车的一臂可能已经在三连里，仍画出完整绣样，不多消第二次。
  const overlap = pin && placePin(pin.item, to, swapped).stencil.filter(i => run.includes(i));
  const swatch: Swatch = { ...cloth(swapped, left, top, size), id, from, to, run, pin, extra, overlap };
  return { board, pins, match, swatch };
}

function relayCloth({ first, next, board }: Relay): Swatch {
  // 实盘可能有八列九行。围住这次放线的范围，留出一圈背景，避免把两枚扣在小屏上缩得过小。
  const cells = [first.cell, ...first.extra, ...next.extra];
  const xs = cells.map(col), ys = cells.map(row);
  const xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
  const size = Math.max(5, xmax - xmin + 1, ymax - ymin + 1);
  const crop = (values: number[], lo: number, hi: number) =>
    Math.max(Math.min(...values), Math.min(Math.max(...values) - size + 1, Math.floor((lo + hi - size + 1) / 2)));
  const occupied = Array.from(board, (c, i) => isPatch(c) ? [i] : []).flat();
  const left = crop(occupied.map(col), xmin, xmax);
  const top = crop(occupied.map(row), ymin, ymax);
  return {
    ...cloth(board, left, top, size), id: 'combo:relay', run: [first.cell], from: first.cell, to: first.cell,
    extra: first.extra, pin: first, next,
  };
}

export function example(lesson: Lesson): Swatch {
  const { id } = lesson;
  if (id === 'combo:relay' && lesson.relay) return relayCloth(lesson.relay);
  if (id === 'shape:puff' || id === 'combo:relay') throw new Error('教学缺少交点或接力记录');
  return sampleMove(id, lesson.color, lesson.vertical).swatch;
}

export const itemOf = (lesson: Lesson) => lesson.id.startsWith('item:') ? lesson.id.slice(5) as ItemId : undefined;
