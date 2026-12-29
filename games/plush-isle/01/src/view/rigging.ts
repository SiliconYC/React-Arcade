import { col, row, SIDE } from '../game/board';
import { cupCenter, GRAIN, OPEN_TICK, rails } from '../game/hardware';
import type { Journey } from '../game/flight';
import { clamp, ease, type Paint, type Sprites } from './sprites';

// 只用布衬、包边与棉线表现地形，刻意避开绣片成对的扣耳。
function trimLine(ctx: Paint, size: number, dye: string, shade: string, stitch = '#ffedbf') {
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = shade;
  ctx.lineWidth = size;
  ctx.stroke();
  ctx.strokeStyle = dye;
  ctx.lineWidth = size * .74;
  ctx.stroke();
  ctx.setLineDash([.06, .071]);
  ctx.strokeStyle = stitch;
  ctx.lineWidth = .024;
  ctx.stroke();
  ctx.restore();
}

/** 颗粒碰撞和可见折边采用同一组尺寸。在绣片背后的斜面要等拆掉绣片才露出来。 */
export function folds(ctx: Paint, sprites: Sprites, game: Journey) {
  const { level, board } = game;
  const { top, left, route } = level;
  if (!route?.slide && !route?.weir && !route?.pleats) return;
  ctx.save();
  ctx.translate(left, top);
  if (route.slide) {
    const r = Math.floor(route.slide / 10);
    const path = rails(level).filter(({ x }) => {
      const cell = (top + r - 1) * SIDE + left + Math.floor(x / GRAIN);
      return board[cell] === '.';
    });
    // 同一条绸面共用一片底布，物理台阶之间不画竖缝。
    if (path.length) {
      const start = path[0], last = path.at(-1)!;
      const a = start.x / GRAIN, b = (last.x + last.w) / GRAIN, base = r + 1;
      const low = (start.y + .5) / GRAIN, high = (last.y - .5) / GRAIN;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a, base);
      ctx.lineTo(a, low);
      ctx.lineTo(b, high);
      ctx.lineTo(b, base);
      ctx.clip();
      ctx.drawImage(sprites.loom, 801, 940, 244, 119, a, high, b - a, base - high);
      ctx.fillStyle = '#c5754780';
      ctx.fillRect(a, high, b - a, base - high);
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(a, low);
      ctx.lineTo(b - .035, high);
      trimLine(ctx, .11, '#f6c482', '#ab6346');
    }
  } else {
    for (const { x, y, w, h } of rails(level)) {
      const a = (x + .5) / GRAIN, b = (y + .5) / GRAIN;
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.lineTo(a + (w - 1) / GRAIN, b + (h - 1) / GRAIN);
      trimLine(ctx, .16, '#75babb', '#295e68');
    }
  }
  ctx.restore();
}

// 预挖的同一条槽只在两端卷边。砂开始流过后，原先翻好的布边仍在。
export function cuffs(ctx: Paint, game: Journey, calm: boolean) {
  const { level, board, last } = game;
  if (!level.route?.prepare) return;
  ctx.save();
  for (let y = level.top; y < SIDE; y++) {
    const start = y * SIDE + level.left;
    for (let i = start; i < start + level.width; i++) {
      if (board[i] !== '.' || level.board[i] === '.') continue;
      const since = !calm && last?.cells.includes(i) ? game.age - last.at : 1;
      const open = ease(since / .5);
      // 缝一层浅色衬里，翻好的空槽在砂到达之前也能辨认。槽内不画格线。
      ctx.fillStyle = '#60cdb33b';
      ctx.fillRect(col(i), y + 1, 1, 1);
      for (const d of [-1, 1]) {
        if (board[i + d] === '.') continue;
        ctx.save();
        ctx.translate(col(i) + .5, y + 1.5);
        ctx.scale(d, 1);
        const bend = -.22 + .59 * open;
        const fabric = ctx.createLinearGradient(bend, 0, .5, 0);
        fabric.addColorStop(0, '#247777');
        fabric.addColorStop(.55, '#8dcbb4');
        fabric.addColorStop(1, '#327e78');
        ctx.beginPath();
        ctx.moveTo(.49, -.49);
        ctx.bezierCurveTo(bend, -.34, bend, .34, .49, .49);
        ctx.lineTo(.49, -.49);
        ctx.fillStyle = fabric;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(.456, -.417);
        ctx.bezierCurveTo(bend, -.24, bend, .24, .456, .417);
        trimLine(ctx, .081, '#9adab5', '#388c7c');
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function pin(ctx: Paint, x: number, y: number, r: number) {
  const gold = ctx.createRadialGradient(x - r * .33, y - r * .5, 0, x, y, r);
  gold.addColorStop(0, '#fff6d6');
  gold.addColorStop(.6, '#ecad6e');
  gold.addColorStop(1, '#84432e');
  ctx.beginPath();
  ctx.fillStyle = gold;
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** 轮轴、导线扣、活结之间是一根连续棉线，解开后从结头向轴心卷回。 */
function thread(ctx: Paint, x: number, y: number, end: number, hem: number, side: number,
  pull: number, reel: number, inspect: number) {
  if (reel >= 1) return;
  const guide = x - .135 * side;
  const h = hem - y, w = Math.abs(end - guide), length = h + w;
  const stop = (1 - reel) * length;
  const across = Math.max(0, stop - h);
  const slack = (1 - pull) * (.068 + .045 * inspect);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(guide, y);
  ctx.quadraticCurveTo(guide + side * slack, y + Math.min(h, stop) / 2, guide, y + Math.min(h, stop));
  if (across > 0) {
    ctx.quadraticCurveTo(guide - side * across / 2, hem + slack, guide - side * across, hem);
  }
  ctx.lineDashOffset = -pull * .62 - reel * length;
  trimLine(ctx, .097, '#ed6450', '#872e25', '#ffbc94');
  pin(ctx, guide, hem, .09);
  if (inspect > 0 && inspect < 1) {
    const t = length * (1 - inspect);
    pin(ctx, guide - side * Math.max(0, t - h), y + Math.min(t, h), .085);
  }
  ctx.restore();
}

function knot(ctx: Paint, sprites: Sprites, x: number, y: number, side: number, free: boolean,
  loosen: number, flip: number, pulse: number) {
  const span = .98 - flip * .84;
  const h = (free ? .65 : .36) + .08 * pulse;
  ctx.save();
  ctx.translate(x + side * flip * .406, y - (free ? .075 : .01) - .043 * Math.sin(flip * Math.PI));
  ctx.rotate(side * (.05 * pulse + .09 * loosen * (1 - flip)));
  ctx.scale(span, h / .73);
  ctx.drawImage(sprites.door, -.7, -.69, 1.4, 1.4);
  ctx.restore();
  if (flip <= 0) return;
  ctx.save();
  ctx.globalAlpha = flip;
  ctx.beginPath();
  ctx.moveTo(x + side * .41, y - .219);
  ctx.lineTo(x + side * .41, y + .12);
  trimLine(ctx, .162, '#a0bc8a', '#3a6b59');
  ctx.restore();
}

/** 压扣只占格缝。布斗贴在外侧，未消的绣片仍能从任一侧拿起。 */
export function rigging(ctx: Paint, sprites: Sprites, game: Journey, calm: boolean, busy: boolean, flush = false) {
  const { level, board, sand, idle } = game;
  const next = sand.wheels.findIndex(t => t === 0);
  // 正式盘的木轮共同束住整排袋口。同一条棉线穿过每一扇布门，最后一只轮松开才放行。
  const shared = level.pocket && level.winches.length && level.mouths.length > 1;
  let tension = 1, opening = 1, tug = 0;
  for (const [k, { gate, scoop }] of level.winches.entries()) {
    const tick = sand.wheels[k], side = col(scoop) === level.left ? -1 : 1;
    const x = col(scoop) + .5 + side * (flush ? .183 : level.pocket ? .545 : .79);
    const y = cupCenter(level.winches[k]) / GRAIN - (flush ? .247 : 0);
    const end = col(gate) + .5, hem = row(gate) + (row(gate) === SIDE - 1 ? 2.076 : 1.964);
    const look = !busy && !calm && k === next && game.playable && !game.manualHint
      ? clamp((idle - 3.14) / 1.65) : 0;
    const touch = Math.sin(clamp(look * 2.7) * Math.PI);
    const nod = Math.sin(clamp((look - .72) / .28) * Math.PI);
    const fraction = tick / OPEN_TICK, released = tick === OPEN_TICK ? game.age - game.opened[k] : 0;
    const spring = !calm && released >= 0 && released < .55 ?
      Math.sin(released * 17) * Math.exp(-released * 6) * .21 : 0;
    const reel = ease(released / .42), flip = ease((fraction - .68 + released * 2.6) / .70);
    const last = shared ? level.mouths[side < 0 ? level.mouths.length - 1 : 0] + .5 : end;
    thread(ctx, x + (flush ? .359 * side : 0), y, last, hem, side, ease(fraction * 1.53), reel, look);
    if (shared) {
      tension = Math.min(tension, fraction);
      opening = Math.min(opening, flip);
      tug = Math.max(tug, touch);
    } else knot(ctx, sprites, end, hem, side, board[gate] === '.', fraction, flip, touch);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(side * (Math.PI / 6 - 2.0944 * ease(fraction) - spring + .116 * nod));
    const base = (board[scoop] === '.' ? 1.23 : 1.13) + .058 * nod;
    const w = !level.pocket ? base : base * (flush ? .55 : .68);
    ctx.drawImage(sprites.wheel, -.7 * w, -.692 * w, 1.4 * w, 1.4 * w);
    if (tick && fraction < .86) {
      ctx.globalAlpha = 1 - ease((fraction - .43) / .43);
      for (let j = 0; j < 3; j++) {
        ctx.drawImage(sprites.beads[j], -side * .485 + (j - 1) * .067, .12 - (j % 2) * .052, .135, .135);
      }
    }
    ctx.restore();
  }
  if (shared) {
    for (const x of level.mouths) {
      const gate = (SIDE - 1) * SIDE + x;
      const side = x < level.left + level.width / 2 ? -1 : 1;
      knot(ctx, sprites, x + .5, SIDE + 1.076, side, board[gate] === '.', tension, opening, tug);
    }
  }
}
