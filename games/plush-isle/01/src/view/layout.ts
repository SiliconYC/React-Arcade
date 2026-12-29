import { SIDE } from '../game/board';
import type { Flight } from '../game/levels';

export interface Layout {
  width: number;
  height: number;
  unit: number;
  /** 第一排绣片在 y + unit。极矮的横屏只压缩其上方的储砂区。 */
  x: number;
  y: number;
  trim: number;
  short: boolean;
  /** 竖屏大盘只画上下两条布边，格子从第一像素开始可操作。 */
  flush: boolean;
  level: Flight;
  /** 横屏对比工具占据两侧空间时，给角色保留的上下边界。 */
  pockets?: { left: number; right: number; leftRoom: number; rightRoom: number };
}

// 高度取自扣除底栏的可见舞台。短横屏左右各让出两颗、三颗布扣。
export function measure(width: number, height: number, splitDock: boolean, level: Flight, trial = false): Layout {
  const cols = level.width, rows = level.height + 1;
  // 接近方形的小屏仍用整行底栏，只把吊篮和云移到两侧。
  const short = splitDock || (height < 390 && width >= height * 1.15);
  let unit: number, x: number, y: number, trim = 0;
  const border = level.winches.length && !level.pocket ? 1.84 : .97;
  const wide = level.pocket && cols >= 6;
  const phone = wide && width <= 560 && !short && height > width;
  let flush = false;
  const left = width >= 550 ? 104 : 151, right = 104;
  const dock = Math.max(44, Math.min(54, height * .12)) + 7;
  const pockets = trial && splitDock ? {
    left, right, leftRoom: Math.max(0, height - dock * 2 - 6 - left), rightRoom: Math.max(0, height - dock * 3 - 6 - right),
  } : undefined;
  if (phone && rows * width / cols + 86 <= height) {
    unit = width / cols;
    x = 0;
    const spare = height - rows * unit;
    // 短盘随整块空白下移，拇指够得到首排。再宽会裁掉乘客或挡住风羽。
    const portrait = Math.max(2.94 * unit, .466 * width);
    y = Math.min(spare - .54 * unit, Math.max(57, Math.min(spare * .555, portrait)));
    flush = true;
  } else if (wide && !short) {
    const pad = width > 560 ? .9 : .53;
    const extra = width > 560 && (level.pocket?.bows?.length || level.pocket?.collect) ? 2.42 : 2.06;
    unit = Math.max(1, Math.min(width / (cols + pad), (height - 68) / (rows + .66), height / (rows + extra)));
    x = (width - cols * unit) / 2;
    y = Math.min((height - rows * unit) * (extra > 2.06 ? .619 : .57), unit * 2.94);
  } else if (splitDock && (level.height >= 5 || trial)) {
    // 两侧放工具栏。压缩储砂层时，保留一颗完整的金星和目标布签的高度。
    const margin = level.pocket ? 1.12 : .86;
    const goal = level.pocket?.collect || level.pocket?.bows?.length;
    const maxTrim = !level.pocket ? .64 : goal ? .12 : .28;
    trim = Math.min(maxTrim, Math.max(0, rows + margin - height / 44));
    const sides = !trial ? 118 : width >= 550 ? 228 : 154;
    unit = Math.min((width - sides) / (cols + border), height / (rows + margin - trim));
    x = (width - cols * unit) / 2;
    y = (height - (rows + trim) * unit) / 2 + (level.pocket ? .04 * unit : 0);
  } else if (short) {
    const button = Math.max(44, Math.min(56, height * .126, width * .076));
    const left = 2 * button + 17, right = 3 * button + 22;
    // 两组按键之间过窄时，把棋盘放到按键上方。
    const between = Math.min((width - left - right) / (cols + border), height / (rows + 1.04));
    const room = splitDock ? height - button - 18 : height;
    const above = Math.min((width - 166) / (cols + .79), room / (rows + .83));
    const useSides = splitDock && between >= above;
    unit = Math.max(1, useSides ? between : above);
    x = (width + (useSides ? left - right : 0) - cols * unit) / 2;
    y = useSides ? (height - rows * unit) * .47 : (room - rows * unit) / 2;
  } else {
    const regular = height / (rows + (cols === 5 ? 4.32 : 3.85));
    const compact = Math.min(44, height / (rows + 1.8));
    unit = Math.max(1, Math.min(width / (cols + border), Math.max(regular, compact)));
    x = (width - cols * unit) / 2;
    y = Math.min((height - rows * unit) * .555, unit * (cols + .95) * .59);
  }
  return { width, height, unit, x, y, trim, short, flush, level, pockets };
}

export function slotAt(layout: Layout, x: number, y: number) {
  const { level, unit } = layout;
  const c = Math.floor((x - layout.x) / unit);
  const r = Math.floor((y - layout.y) / unit) - 1;
  return c >= 0 && c < level.width && r >= 0 && r < level.height ?
    (r + level.top) * SIDE + c + level.left : -1;
}
