import { col, isPatch, row, swappedCell, type Move } from '../game/board';
import { PIN_REACH, pinAt, type Journey } from '../game/flight';
import { movement } from './falling';
import { items } from '../game/items';
import { clamp, ease, layer, type Paint, type Sprites } from './sprites';

const x = (i: number) => col(i) + .5;
const y = (i: number) => row(i) + 1.5;

export interface Pose { x: number; y: number; size: number; tilt: number; cell: number }

// 缝在绣片上的白色布扣，缓存一次亚麻底和绣样，缩小时仍能看清彩色剪影。
export function badge(sheet: HTMLImageElement, index: number) {
  return layer(192, 192, ctx => {
    ctx.translate(96, 96);
    const fill = ctx.createLinearGradient(-25, -80, 27, 80);
    fill.addColorStop(0, '#ffffec');
    fill.addColorStop(.6, '#ffefca');
    fill.addColorStop(1, '#efbd7f');
    ctx.fillStyle = fill;
    ctx.shadowColor = '#102025ab';
    ctx.shadowOffsetY = 7;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 83, 0, 2 * Math.PI);
    ctx.fill();
    ctx.shadowBlur = ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#b38458';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.setLineDash([7, 11]);
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, 2 * Math.PI);
    ctx.stroke();
    const w = sheet.width / 4, h = sheet.height / 3;
    const size = index === 0 ? 163 : 136;
    ctx.drawImage(sheet, w * (index % 4), h * Math.floor(index / 4), w, h, -size / 2, -size / 2, size, size);
  });
}

/** 拖动预览与结算都从实际发动位置放线。繁星花由花心向八方散开。 */
function pull(ctx: Paint, from: number, to: number, progress: number, alpha: number, bloom: boolean) {
  // 花瓣间只露短针脚，八条线在花心交叉会遮住笑脸。
  const d = Math.hypot(x(to) - x(from), y(to) - y(from));
  const ux = (x(to) - x(from)) / d, uy = (y(to) - y(from)) / d;
  const ax = x(from) + (bloom ? .36 * ux : .19), ay = y(from) + (bloom ? .36 * uy : .19);
  const dx = x(to) - ax - (bloom ? .29 * ux : 0), dy = y(to) - ay - (bloom ? .29 * uy : 0);
  const sag = bloom ? .035 : Math.min(.19, Math.hypot(dx, dy) * .1);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(ax + dx * progress / 2, ay + (dy / 2 - sag) * progress,
    ax + dx * progress, ay + dy * progress - 2 * sag * (1 - progress) * progress);
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#873732';
  ctx.lineWidth = .067;
  ctx.stroke();
  ctx.strokeStyle = '#ff986e';
  ctx.lineWidth = .049;
  ctx.stroke();
  ctx.strokeStyle = '#fffbdc';
  ctx.lineWidth = .025;
  ctx.setLineDash([.036, .074]);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function pinPainter(art: Sprites, still: boolean) {
  const cache = new Map<string, HTMLCanvasElement>();
  return (ctx: Paint, game: Journey, poses: ReadonlyMap<number, Pose>, preview?: Move, selected = -1) => {
    const { swap, pins } = game;
    if (!pins.length) return;
    const board = swap?.fall?.wave.match.after ?? game.board;
    const firing = swap?.fall ? undefined : swap?.match?.fired ?? preview?.fired;
    const ageAt = (order: number) => swap?.match ? swap.age - swap.duration - pinAt(swap.match, order) : 0;
    // 主绣扣还没被推到目标时，整条接力都等待，避免后一个绣扣无缘无故先放线。
    const waiting = !swap && preview && game.level.pocket && firing?.some(f => {
      if (f.cell !== preview.a && f.cell !== preview.b) return false;
      const pose = poses.get(swappedCell(f.cell, preview.a, preview.b));
      return !pose || pose.cell !== f.cell || Math.hypot(pose.x - x(f.cell), pose.y - y(f.cell)) > .12;
    });
    ctx.save();
    firing?.forEach((f, order) => {
      if (waiting) return;
      const t = ageAt(order);
      const p = swap ? ease((t - .025) / (PIN_REACH - .025)) :
        still || selected !== f.cell ? 1 : ease(game.idle / .22);
      const a = swap ? 1 - ease((t - PIN_REACH) / .15) : .68;
      if (p && a) for (const cell of f.extra) pull(ctx, f.cell, cell, p, a, f.item === 'bloom');
    });
    for (const { cell: origin, item } of pins) {
      const pose = poses.get(origin);
      if (game.level.pocket ? !pose || item === 'bloom' : !isPatch(board[origin])) continue;
      const cell = game.level.pocket && preview && !swap ? swappedCell(origin, preview.a, preview.b) : pose?.cell ?? origin;
      const which = firing?.findIndex(f => f.cell === cell) ?? -1;
      const t = which < 0 ? -1 : ageAt(which);
      const firingNow = !waiting && t >= 0;
      const progress = firingNow && swap ? clamp((t - .065) / .21) : 0;
      if (progress >= 1) continue;
      if (!cache.has(item)) cache.set(item, badge(art.charms, items[item].icon));
      const focus = firingNow || selected === origin;
      const pulse = still ? 0 : Math.cos(game.age * 4.3);
      const rise = firingNow && swap ? ease(t / .15) : 0;
      const side = (focus ? .695 : .6) * (1 + .25 * Math.sin(Math.PI * progress) - ease(progress));
      const inset = focus ? .15 : .185;
      ctx.save();
      ctx.globalAlpha = 1 - ease(progress);
      if (pose) {
        ctx.translate(pose.x, pose.y);
        ctx.rotate(pose.tilt);
        ctx.scale(pose.size / .935, pose.size / .935);
      } else {
        const { dx, dy } = movement(swap, cell, still);
        ctx.translate(x(cell) + dx, y(cell) + dy);
      }
      ctx.translate(inset * (1 - rise), inset - .36 * rise - (focus ? pulse * .018 : 0));
      if (!still) ctx.rotate(.043 * pulse - .26 * rise);
      ctx.drawImage(cache.get(item)!, -side / 2, -side / 2, side, side);
      ctx.restore();
    }
    ctx.restore();
  };
}
