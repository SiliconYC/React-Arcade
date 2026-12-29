import { col, COUNT, isPatch, row, SIDE, type Move } from '../game/board';
import { dropBy, fallTime, POP_SECONDS, SWEEP_DELAY, SWEEP_TIME, sweepAt, unravel, type Exchange, type Journey } from '../game/flight';
import { clamp, drawPatch, ease, type Paint, type Sprites } from './sprites';

/** 底布、图案和没消耗的道具用同一段加速曲线。末端轻轻回弹，不越过袋底。 */
export function descent(swap: Exchange | null, cell: number, calm: boolean) {
  const fall = swap?.fall;
  const rows = fall?.wave.distance[cell];
  if (!fall || !rows) return 0;
  const t = fall.age / fallTime(rows);
  if (calm || t < 1) return dropBy(rows, fall.age);
  return rows - .042 * Math.sin(Math.PI * clamp((t - 1) * fallTime(rows) / .076));
}

const still = { dx: 0, dy: 0 };
export function movement(swap: Exchange | null, cell: number, calm: boolean) {
  const shift = swap?.fall?.wave.shift[cell];
  if (!shift) return still;
  const travel = descent(swap, cell, calm);
  return shift % SIDE ? { dx: Math.sign(shift) * travel, dy: 0 } : { dx: 0, dy: travel };
}

export function looseTiles(ctx: Paint, art: Sprites, game: Journey, calm: boolean) {
  const { swap } = game;
  const board = swap?.fall?.wave.match.after ?? game.board;
  const match = !swap?.fall && swap?.match;
  for (let i = 0; i < COUNT; i++) {
    if (!isPatch(board[i])) continue;
    const { dx, dy } = movement(swap, i, calm);
    const index = match ? match.cleared.indexOf(i) : -1;
    if (index >= 0 && match) {
      const t = ease((swap!.age - swap!.duration - unravel(match, index)) / POP_SECONDS);
      ctx.globalAlpha = 1 - t;
    }
    ctx.drawImage(art.tile, col(i) + dx, row(i) + 1 + dy, 1, 1);
    ctx.globalAlpha = 1;
  }
}

function cord(ctx: Paint, width: number) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#80512e';
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.strokeStyle = '#f39a42';
  ctx.lineWidth = width * .8;
  ctx.stroke();
  ctx.strokeStyle = '#fff1bd';
  ctx.lineWidth = width * .27;
  ctx.setLineDash([.055, .063]);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** 手牌预览和触发共用同一个目标。四连沿棉线拆开，田字星沿弧线飞去解袋底。 */
export function sew(ctx: Paint, art: Sprites, match: Move, age: number | undefined, calm: boolean) {
  match.sweeps?.forEach((s, k) => {
    const preview = age === undefined;
    const t = preview ? 1 : (age - SWEEP_DELAY - sweepAt(match, k)) / SWEEP_TIME;
    if (t < 0 || t >= 1.45) return;
    const p = preview || calm ? 1 : ease(t);
    const square = s.shape === 'square';
    const x = col(s.from) + (square ? 1 : .5);
    const y = row(s.from) + (square ? 2 : 1.5);
    const end = square ? s.extra[0] : s.to;
    const dx = end === undefined ? 0 : col(end) + .5 - x;
    const dy = end === undefined ? 0 : row(end) + 1.5 - y;
    const bend = square ? (dx > 0 ? -.52 : .52) : 0;
    const px = x + dx * p + bend * p * (1 - p) * 2;
    const py = y + dy * p;
    ctx.save();
    ctx.globalAlpha = preview ? .75 : 1 - ease((t - .97) / .48);
    if (s.shape === 'prism' || s.shape === 'puff') {
      const center = s.shape === 'puff';
      const cx = center ? x : (col(s.to) + .5 + x) / 2;
      const cy = center ? y : (row(s.to) + 1.5 + y) / 2;
      for (const tile of s.extra) {
        const tx = col(tile) + .5, ty = row(tile) + 1.5;
        const px = cx + (tx - cx) * p, py = cy + (ty - cy) * p;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo((cx + px) / 2, (cy + py) / 2 - (center ? 0 : .25), px, py);
        cord(ctx, preview ? .04 : .065);
        drawPatch(ctx, art, 'star', px, py, preview ? .22 : .32, p * 2.4);
      }
      drawPatch(ctx, art, 'star', cx, cy, .42 + .32 * Math.sin(p * Math.PI), p * 2.6);
      ctx.restore();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (dx / 2 + bend) * p, y + dy / 2 * p, px, py);
    cord(ctx, preview ? .055 : .098);
    if (square) {
      const size = preview ? .35 : .53 + .14 * Math.sin(p * Math.PI);
      drawPatch(ctx, art, 'star', preview ? x : px, preview ? y : py, size, calm ? 0 : (p - .5) * 2.7);
    } else {
      drawPatch(ctx, art, 'star', px, py, preview ? .29 : .45, p * .8);
    }
    ctx.restore();
  });
}

/** 一根双面羽毛绕两片布转半圈，区分风的救场和玩家自己的普通换位。 */
export function gust(ctx: Paint, art: Sprites, play: Exchange, calm: boolean) {
  const t = clamp(play.age / play.duration);
  const x = (col(play.a) + col(play.b) + 1) * .5;
  const y = (row(play.a) + row(play.b) + 3) * .5;
  const u = art.cargo.width / 2, v = art.cargo.height / 3;
  ctx.save();
  ctx.translate(x, y);
  if (!calm) ctx.rotate(Math.atan2(row(play.b) - row(play.a), col(play.b) - col(play.a)));
  ctx.globalAlpha = ease(t / .18) * (1 - ease((t - .72) / .28));
  const phase = calm ? .5 : ease(t);
  const angle = Math.PI * phase;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(.61 * side * Math.cos(angle), .51 * side * Math.sin(angle));
    ctx.rotate(angle - .55 + (side < 0 ? Math.PI : 0));
    ctx.drawImage(art.cargo, 0, 2 * v, u, v, -.235, -.235, .47, .47);
    ctx.restore();
  }
  ctx.restore();
}
