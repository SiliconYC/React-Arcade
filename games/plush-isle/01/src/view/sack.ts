import { col, isPatch, row, SIDE } from '../game/board';
import type { Flight } from '../game/levels';
import { GRAIN, type Mouth } from '../game/sand';
import { recess } from './stitches';
import { ease, layer, type Paint, type Sprites } from './sprites';

// 四角保留原有毛边和针脚比例，只缩放四边与底布。宽扁的第一关也不会把横向缝线压扁。
function frame(ctx: Paint, img: HTMLImageElement, w: number, h: number, unit: number, flush: boolean) {
  const sx = [0, 1.01, 6.93, 7.936].map(x => img.width * x / 7.936);
  const sy = [0, 1.12, 8.04, 9.076].map(y => img.height * y / 9.076);
  const snap = (v: number) => Math.round((v + .5) * unit) / unit - .5;
  const dx = (flush ? [-.82, -.04, w + .04, w + .82] : [-.35, .4, w - .4, w + .35]).map(snap);
  const dy = [-.425, .4, h - .4, h + .37].map(snap);
  for (let j = 0; j < 3; ++j) for (let i = 0; i < 3; ++i) {
    ctx.drawImage(img, sx[i], sy[j], sx[i + 1] - sx[i], sy[j + 1] - sy[j],
      dx[i], dy[j], dx[i + 1] - dx[i], dy[j + 1] - dy[j]);
  }
}

// 布舌从下摆的针脚里垂下来。没有高光框和凸起按钮底座。
function tab(ctx: Paint, center: number) {
  ctx.save();
  ctx.translate(center, SIDE + 1);
  const dye = ctx.createLinearGradient(0, 0, 0, .38);
  dye.addColorStop(0, '#9f5e40');
  dye.addColorStop(.24, '#dc946a');
  dye.addColorStop(.69, '#ce7b51');
  dye.addColorStop(1, '#ad5f41');
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-.24, .015);
  ctx.lineTo(-.226, .231);
  ctx.quadraticCurveTo(-.223, .273, -.179, .296);
  ctx.lineTo(-.039, .368);
  ctx.quadraticCurveTo(0, .39, .039, .368);
  ctx.lineTo(.179, .296);
  ctx.quadraticCurveTo(.223, .273, .226, .231);
  ctx.lineTo(.24, .015);
  ctx.closePath();
  ctx.strokeStyle = '#793e2852';
  ctx.lineWidth = .043;
  ctx.stroke();
  ctx.fillStyle = dye;
  ctx.fill();
  ctx.save();
  ctx.setLineDash([.035, .045]);
  ctx.strokeStyle = '#ffe6bcbd';
  ctx.lineWidth = .015;
  ctx.beginPath();
  ctx.moveTo(-.187, .046);
  ctx.lineTo(-.173, .231);
  ctx.lineTo(0, .32);
  ctx.lineTo(.173, .231);
  ctx.lineTo(.187, .046);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-.093, .13);
  ctx.lineTo(0, .216);
  ctx.lineTo(.093, .13);
  ctx.lineWidth = .044;
  ctx.strokeStyle = '#fff1cf';
  ctx.stroke();
  ctx.restore();
}

function mouth(ctx: Paint, lip: Mouth) {
  const x = lip.left / GRAIN, end = lip.right / GRAIN;
  if (!lip.open) return tab(ctx, (x + end) / 2);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.roundRect(x - .012, SIDE + 1, end - x + .024, .6, .045);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  for (const [p, d] of [[x, 1], [end, -1]]) {
    ctx.save();
    ctx.translate(p, SIDE + 1);
    ctx.scale(d, 1);
    const grad = ctx.createLinearGradient(-.19, .12, 0, .32);
    grad.addColorStop(0, '#c7885c');
    grad.addColorStop(.29, '#fff1cd');
    grad.addColorStop(.66, '#f4c593');
    grad.addColorStop(1, '#af6943');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-.29, 0);
    ctx.quadraticCurveTo(.041, -.03, .018, .353);
    ctx.bezierCurveTo(.01, .508, -.152, .45, -.191, .354);
    ctx.lineTo(-.23, .25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fff9db';
    ctx.lineWidth = .022;
    ctx.lineCap = 'round';
    ctx.setLineDash([.05, .051]);
    ctx.beginPath();
    ctx.moveTo(-.22, .143);
    ctx.quadraticCurveTo(-.095, .139, -.07, .374);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** 原来的布舌从中央分开，向两侧卷起。中间始终给第一股出袋的砂让路。 */
export function unfold(ctx: Paint, slots: Mouth[], age: number) {
  if (age < 0 || age >= .22) return;
  const t = ease(age / .22);
  for (const lip of slots) {
    if (!lip.open) continue;
    const x = (lip.left + lip.right) / (2 * GRAIN);
    for (const d of [-1, 1]) {
      ctx.save();
      ctx.translate(x + d * t * .39, SIDE + 1);
      ctx.rotate(-d * .52 * t);
      ctx.scale(1 - t * .56, 1 - t * .21);
      ctx.globalAlpha = 1 - ease((t - .52) / .48);
      ctx.beginPath();
      ctx.rect(0, -.006, d * .3, .44);
      ctx.clip();
      ctx.translate(0, -SIDE - 1);
      tab(ctx, 0);
      ctx.restore();
    }
  }
}

function straps(ctx: Paint, w: number) {
  for (const x of [w * .18, w * .82]) {
    const g = ctx.createLinearGradient(x - .094, 0, x + .094, 0);
    g.addColorStop(0, '#ac7445');
    g.addColorStop(.3, '#fff4de');
    g.addColorStop(.75, '#f6dbba');
    g.addColorStop(1, '#b7794b');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x - .09, -.361, .18, .411, .079);
    ctx.fill();
  }
}

/** 材质只在布口或棋盘变化时重画。其余帧沿用缓存的毛毡。 */
export function sack(sprites: Sprites, level: Flight, board: string, slots: Mouth[], resolution: number, flush = false) {
  const u = Math.min(212, Math.max(68, Math.ceil(resolution)));
  const { width: w, height, top, left } = level, h = height + 1;
  return layer((w + 1) * u, (h + 1) * u, ctx => {
    ctx.scale(u, u);
    ctx.translate(.5, .5);
    frame(ctx, sprites.frame, w, h, u, flush);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, flush ? 0 : .265);
    ctx.clip();
    const shade = ctx.createLinearGradient(0, 0, 0, 1);
    shade.addColorStop(0, '#081f2ad1');
    shade.addColorStop(.6, '#001d2d82');
    shade.addColorStop(1, '#001d2d70');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, 1);
    ctx.translate(-left, -top);
    if (!level.falling) for (let i = 0; i < board.length; i++) {
      if (row(i) < top) continue;
      if (board[i] === '.') recess(ctx, board, i);
      else if (isPatch(board[i])) ctx.drawImage(sprites.tile, col(i), row(i) + 1, 1, 1);
    }
    ctx.restore();
    straps(ctx, w);
    ctx.translate(-left, -top);
    for (const lip of slots) mouth(ctx, lip);
  });
}
