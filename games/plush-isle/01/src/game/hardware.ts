import { COUNT, SIDE, col, row, type Board } from './board';
import type { Flight, Winch } from './levels';

export const OPEN_TICK = 22;
export const GRAIN = 8;
/** 外侧布斗只有四分之一格伸入砂槽。 */
export const CUP = 2;

/** 固定折边用相对储砂层的粒子坐标绘制与碰撞，两者共用一份尺寸。 */
export interface Rail {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function rails(level: Flight): Rail[] {
  const pieces: Rail[] = [];
  for (const c of level.route?.pleats ?? []) {
    pieces.push({ x: c * GRAIN - 1, y: 0, w: 1, h: GRAIN });
  }
  if (level.route?.weir) {
    // 两个独立入口各有一处浅兜。封住直落的路，星砂要铺到半格高才能进中央的空槽。
    const floor = level.height * GRAIN, far = (level.width - 1) * GRAIN;
    for (const x of [0, far]) pieces.push({ x, y: floor - 1, w: GRAIN, h: 1 });
    for (const x of [GRAIN - 1, far]) pieces.push({ x, y: floor - 4, w: 1, h: 4 });
  }
  if (level.route?.slide) {
    const { slide } = level.route;
    const y = (Math.floor(slide / 10) + 1) * GRAIN;
    const start = (slide % 10 - 1) * GRAIN;
    for (let x = start + 4; x < level.width * GRAIN; x += 4) {
      const h = (x - start) / 4;
      pieces.push({ x, y: y - h, w: 4, h });
    }
  }
  return pieces;
}

/** 只给提示算距离。水车必须接到上游，才能跨过对应的布门。
 * 关卡校验会逐分支和真实粒子核对。画面上的解扣和救援只由粒子触发。 */
export function reach(level: Flight, board: Board) {
  const reached = new Uint8Array(COUNT);
  const closed = (i: number) => level.winches.some(w => w.gate === i && !reached[w.scoop]);
  for (let round = 0; round <= level.winches.length; round++) {
    for (let r = level.top; r < SIDE; r++) {
      for (let c = level.left; c < level.left + level.width; c++) {
        const i = r * SIDE + c;
        if (board[i] !== '.' || reached[i]) continue;
        if (r > level.top && (!reached[i - SIDE] || closed(i - SIDE))) continue;
        for (let k = i; row(k) === r && board[k] === '.'; --k) reached[k] = 1;
        for (let k = i + 1; row(k) === r && board[k] === '.'; ++k) reached[k] = 1;
      }
    }
  }
  return reached;
}

export function routeOpen(level: Flight, board: Board) {
  const reached = reach(level, board);
  const closed = (i: number) => level.winches.some(w => w.gate === i && !reached[w.scoop]);
  return level.mouths.some(c => {
    const i = COUNT - SIDE + c;
    return reached[i] && !closed(i);
  });
}

export const below = (i: number) => (row(i) + 2) * GRAIN;
export const leftOf = (i: number) => col(i) * GRAIN;
export const cupEdge = (level: Flight, i: number) =>
  leftOf(i) + (col(i) === level.left ? 0 : GRAIN - CUP);
export const cupCenter = (winch: Winch) => below(winch.scoop) - (winch.low ? 2 : 4);
