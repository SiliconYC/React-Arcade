import { col } from '../game/board';
import { cupCenter, GRAIN } from '../game/hardware';
import type { Journey } from '../game/flight';
import type { Layout } from './layout';
import { ease, type Paint, type Sprites } from './sprites';

type Spot = { x: number; y: number; size: number };

function perch(ctx: Paint, art: Sprites, which: number, count: number, t: number) {
  ctx.drawImage(art.loom, 604, 724, 635, 449, -.5, -.35, 1, .707);
  // 小啾坐在前后两层编绳之间。结算时会揭开本趟多一只的整张照片。
  for (let i = 0; i < count; i++) {
    ctx.save();
    const x = (i - (count - 1) / 2) * .31;
    const w = count === 1 ? .54 : .455;
    const [sx, sy] = [[6, 0], [637, 0], [2, 612]][which];
    ctx.translate(x, -.246 + .018 * Math.sin(t * 3 + i * 3));
    ctx.rotate(x + .027 * Math.sin(t * 2));
    ctx.drawImage(art.friends, sx, sy, 603, 601, -w / 2, -w / 2, w, w);
    ctx.restore();
  }
  if (count) ctx.drawImage(art.loom, 604, 900, 635, 273, -.5, -.073, 1, .43);
}

/** 第一章以后的紫云带着兔耳枕，陪玩家把三窝小啾逐个送回家。 */
export function welcome(ctx: Paint, images: Sprites, layout: Layout, group: number, count: number,
  foot: number, t: number, win: number): Spot {
  const { width, height, short, unit, x, y, level } = layout;
  const side = (width - x) / unit - level.width;
  const { pockets } = layout;
  const size = short ? Math.min(2.35, side * .65, height / unit * .31, (pockets?.rightRoom ?? Infinity) / unit) :
    Math.min(Math.max(.85, foot - .41), (level.width + .38) * .575);
  const bob = Math.sin(2.18 * t) * .039;
  const cx = short ? level.width + .615 * side : level.width / 2 + .348 * size;
  const cy = pockets ? (pockets.right + pockets.rightRoom / 2 - y) / unit :
    short ? (height * .268 - y) / unit : level.height + 1 + .24 + foot * .47 - win * .43;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(size, size);
  ctx.drawImage(images.friends, 607, 609, 647, 645, -.5, -.5, 1, 1);
  if (!short || side > size * 1.9 + .9) {
    ctx.translate(short ? -.78 : -.807, .117 - bob * .53);
    ctx.scale(.857, .857);
    perch(ctx, images, group, count, t);
  }
  ctx.restore();
  return { x: cx, y: cy + bob + size * .282, size };
}

/** 随风而起的信物。竖屏飘在袋底，横屏移到右手边，始终让开棋盘。 */
export function cargo(ctx: Paint, images: Sprites, m: Layout, slot: number,
  foot: number, time: number, win: number) {
  const { width, height, short, unit, x, y, level } = m;
  const side = (width - x) / unit - level.width;
  const { pockets } = m;
  const room = pockets?.rightRoom ?? Infinity;
  const w = short ? Math.min(room / unit, Math.max(.7, Math.min(2, side * .66, height / unit * .335))) :
    Math.min(1.52, Math.max(.72, foot - .36));
  const cx = short ? level.width + side * .54 : level.width * .5;
  const cy = pockets ? (pockets.right + room / 2 - y) / unit : short ? (height * .39 - y) / unit : level.height + 1 + .196 + foot * .50;
  const cell = images.cargo.width / 2;
  ctx.save();
  ctx.translate(cx, cy + Math.sin(time * 2.18) * .046 - .60 * win);
  ctx.rotate(-.07 + .06 * Math.sin(time * 1.54) + .13 * win);
  ctx.drawImage(images.cargo, cell * (slot % 2), cell * Math.floor(slot / 2), cell, cell,
    -w / 2, -w * .5, w, w);
  ctx.restore();
}

function satin(ctx: Paint, width: number) {
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = '#912622';
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.strokeStyle = '#e54338';
  ctx.lineWidth = width * .78;
  ctx.stroke();
  ctx.strokeStyle = '#ff9d72';
  ctx.setLineDash([.045, .065]);
  ctx.lineWidth = width * .15;
  ctx.stroke();
  ctx.setLineDash([]);
}

// 最后一推使两轮都转动才送来两根飘带。按真实轮轴位置起飞，在紫云的枕头上打结。
export function ribbons(ctx: Paint, game: Journey, pillow: Spot, lift: number, calm: boolean) {
  const { x, y, size } = pillow;
  const t = game.finishAge;
  for (const [k, { scoop }] of game.level.winches.entries()) {
    const side = k === 0 ? 1 : -1;
    const a = ease((t - .025 - k * .135) / .97);
    if (a <= 0 || a >= 1 || calm) continue;
    const wx = col(scoop) - game.level.left + .5 + side * .775;
    const wy = cupCenter(game.level.winches[k]) / GRAIN - game.level.top + lift;
    ctx.save();
    ctx.beginPath();
    const boom = Math.sin(a * Math.PI);
    const from = a * a, to = 1 - (1 - a) ** 3;
    for (let i = 0; i <= 32; i++) {
      const v = from + (to - from) * i / 32;
      const xx = wx + (x - wx) * v + side * boom * Math.sin(3 * Math.PI * v + t * 4) * .38;
      const yy = wy + (y - wy) * v - .36 * Math.sin(2 * Math.PI * v);
      if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    satin(ctx, .137);
    ctx.restore();
  }
  const open = calm ? 1 : ease((t - .83) / .43);
  if (!open) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size * open, size * open);
  for (const d of [-1, 1]) {
    ctx.save();
    ctx.scale(d, 1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(.27, -.222, .423, .144, 0, 0);
    ctx.quadraticCurveTo(.15, .043, .21, .161);
    satin(ctx, .084);
    ctx.restore();
  }
  ctx.fillStyle = '#c12f24';
  ctx.beginPath();
  ctx.roundRect(-.054, -.062, .108, .125, .042);
  ctx.fill();
  ctx.restore();
}
