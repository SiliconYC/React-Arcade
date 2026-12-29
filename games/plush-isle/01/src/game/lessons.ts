import { COUNT, isColor, isPatch, SIDE, swappedCell, type Board, type Color, type Move, type Sweep } from './board';
import { isItemId, items, type ItemId, type Pin } from './items';

// 只从实机开局和已提交的消除轮次采集。提示搜索、拖动预览和关卡编号都不解锁图鉴。
export type Encounter = { kind: 'opening'; board: Board; pins: readonly Pin[] } |
  { kind: 'contact'; board: Board; move: Move };
export type Shape = Sweep['shape'];
export type Topic = `shape:${Shape}` | `item:${ItemId}` | 'combo:relay';
export type Arm = -1 | 0 | 1;
export type Cross = { color: Color; x: Arm; y: Arm };
type Fired = NonNullable<Move['fired']>[number];
/** 用玩家第一次接力的原盘重播，避免图鉴里出现尚未见过的道具。 */
export type Relay = { board: Board; first: Fired; next: Fired };
export interface Lesson {
  id: Topic;
  title: string;
  caption: string;
  cross?: Cross;
  color?: Color;
  vertical?: boolean;
  relay?: Relay;
}

/** x、y 是两个三连的中点相对交点的偏移。长线只截取包含交点的连续三枚。 */
export function crossing(board: Board, m: Move, center: number): Cross {
  const at = (offset: number) => board[swappedCell(center + offset, m.a, m.b)];
  const color = at(0);
  if (!isColor(color)) throw Error('交点应当是有颜色的绣片');
  const middle = (step: number): Arm => at(-step) !== color ? 1 : at(step) !== color ? -1 : 0;
  return { color, x: middle(1), y: middle(SIDE) };
}

// 图鉴顺序与解锁顺序分开。两种四连各自解锁，不把另一种方向当作已见。
const shapes = {
  square: ['田字飞星', '飞星打掉短列最底一枚'],
  row: ['横向四连', '横着连四枚，清一行'],
  column: ['竖向四连', '竖着连四枚，清一列'],
  puff: ['交叉爆破', '横竖各三连，炸开九宫格'],
  prism: ['五连清色', '直线连五枚，同色全消'],
} satisfies Record<Shape, [string, string]>;
const captions = {
  shuttle: '消掉带扣绣片，清一行',
  dart: '向下穿两格',
  kite: '吹开上下左右四格',
  fan: '扇开下一行的三格',
  anchor: '拆掉同列最底两格',
  shell: '右、下、右下各一格',
  frost: '消掉四个斜角',
  bell: '左上、右下各穿两格',
  horseshoe: '吸走最近的两枚同色绣片',
  rocket: '同列上方全消',
  prism: '沿彩虹消掉五格',
  bloom: '不用三连，推一格就炸',
} satisfies Record<ItemId, string>;

export const lessons: Lesson[] = [
  ...(Object.keys(shapes) as Shape[]).map((key): Lesson => ({
    id: `shape:${key}`, title: shapes[key][0], caption: shapes[key][1],
  })),
  { id: 'combo:relay', title: '绣扣接力', caption: '打中另一枚，它也会发动' },
  ...(Object.keys(captions) as ItemId[]).map((key): Lesson => ({
    id: `item:${key}`, title: items[key].name, caption: captions[key],
  })),
];

/** 四连的 from / to 已经延伸到整排的边界，不能直接用端点的颜色。 */
function signature(board: Board, m: Move, s: Sweep): Partial<Lesson> {
  if (s.shape === 'puff') return { cross: crossing(board, m, s.from) };
  const tile = (cell: number) => board[swappedCell(cell, m.a, m.b)];
  const step = s.to - s.from >= SIDE ? SIDE : 1;
  if (s.shape === 'column' || s.shape === 'row') {
    for (let i = s.from; i <= s.to - 3 * step; i += step) {
      const color = tile(i);
      if (isColor(color) && [1, 2, 3].every(k => tile(i + k * step) === color)) return { color };
    }
    return {};
  }
  const color = tile(s.from);
  return { color: isColor(color) ? color : undefined, vertical: s.shape === 'prism' && step === SIDE };
}

export function discover(event: Encounter, known: ReadonlySet<Topic>): Lesson[] {
  const fresh: Lesson[] = [];
  function add(id: Topic, example?: () => Partial<Lesson>) {
    if (known.has(id) || fresh.some(l => l.id === id)) return;
    const lesson = lessons.find(l => l.id === id);
    if (!lesson) return;
    fresh.push(example ? { ...lesson, ...example() } : lesson);
  }
  const { board } = event;
  function item(id: string, origin: number) {
    const color = board[origin];
    if (isItemId(id)) add(`item:${id}`, () => isColor(color) ? { color } : {});
  }
  if (event.kind === 'opening') {
    for (const p of event.pins) item(p.item, p.cell);
  } else {
    const { move } = event;
    const { a, b, fired = [] } = move;
    for (const s of move.sweeps ?? []) add(`shape:${s.shape}`, () => signature(board, move, s));
    for (const f of fired) item(f.item, swappedCell(f.cell, a, b));
    // 同时消掉两枚带扣绣片不算接力。只有前一枚直接击中后一枚才讲。
    for (const first of fired) {
      const next = fired.find(f => first.extra.includes(f.cell));
      if (!next) continue;
      add('combo:relay', () => ({
        relay: { board: Array.from(board, (_, i) => board[swappedCell(i, a, b)]).join(''), first, next },
      }));
      break;
    }
  }
  return fresh;
}

// 每条独立保存，避免不同标签页各发现一条时覆盖。规则和关卡成绩分别存储。
export const lessonKey = (id: Topic) => 'plush-isle:guide:v1:' + id;
export function readLessons() {
  const known = new Set<Topic>();
  try {
    for (const { id } of lessons) if (localStorage.getItem(lessonKey(id)) === '1' &&
      (id !== 'combo:relay' || readRelay())) known.add(id);
  } catch { /* 禁用本机存储时仍可在本局中翻阅。 */ }
  return known;
}

const sampleKey = lessonKey('combo:relay') + ':sample';
export function readRelay(): Relay | undefined {
  try {
    const stored = localStorage.getItem(sampleKey);
    if (!stored) return;
    const r: Relay = JSON.parse(stored);
    if (typeof r.board !== 'string' || r.board.length !== COUNT || /[^.HFLPMCB#]/.test(r.board)) return;
    const valid = (i: number) => Number.isInteger(i) && isPatch(r.board[i]);
    const safe = (f: Fired) => f && isItemId(f.item) && valid(f.cell) &&
      Array.isArray(f.extra) && f.extra.length <= COUNT && f.extra.every(valid);
    if (safe(r.first) && safe(r.next) && r.first.cell !== r.next.cell && r.first.extra.includes(r.next.cell)) return r;
  } catch { /* 存储不可用或单条损坏时，其余页面仍可翻阅。 */ }
}
export function remember(id: Topic, relay?: Relay) {
  try {
    if (id === 'combo:relay' && relay) localStorage.setItem(sampleKey, JSON.stringify(relay));
    localStorage.setItem(lessonKey(id), '1');
  } catch { /* 本页由图鉴状态保存。 */ }
}
