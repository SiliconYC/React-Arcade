import { col, row, SIDE, type Move } from '../game/board';
import { drawPatch, ease, layer, type Paint, type Sprites } from './sprites';

// 指尖是这张小图的原点。指套、袖口和星形绣章一起缓存，不遮住实际可以按下的格子中心。
export function mitten(sprites: Sprites) {
  return layer(280, 320, ctx => {
    ctx.scale(200, 200);
    ctx.translate(.59, .13);
    ctx.lineJoin = ctx.lineCap = 'round';
    const fill = ctx.createLinearGradient(0, 0, .15, .93);
    fill.addColorStop(0, '#fffef2');
    fill.addColorStop(.6, '#fff2d7');
    fill.addColorStop(1, '#e7b584');
    ctx.beginPath();
    ctx.moveTo(-.118, .54);
    ctx.lineTo(-.118, .135);
    ctx.bezierCurveTo(-.118, -.048, .112, -.047, .112, .135);
    ctx.lineTo(.112, .337);
    ctx.quadraticCurveTo(.25, .264, .319, .406);
    ctx.quadraticCurveTo(.465, .364, .504, .512);
    ctx.quadraticCurveTo(.669, .514, .629, .755);
    ctx.quadraticCurveTo(.604, .938, .472, 1.02);
    ctx.lineTo(.041, 1.007);
    ctx.bezierCurveTo(-.028, .94, -.288, .702, -.323, .6);
    ctx.bezierCurveTo(-.388, .453, -.222, .387, -.118, .54);
    ctx.closePath();
    ctx.shadowColor = '#1e110bd4';
    ctx.shadowBlur = 19;
    ctx.shadowOffsetY = 11;
    ctx.lineWidth = .058;
    ctx.strokeStyle = '#69391d';
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#dfa273';
    ctx.lineWidth = .023;
    ctx.stroke();
    ctx.strokeStyle = '#a9653e8c';
    ctx.lineWidth = .014;
    for (const [x, y] of [[.112, .337], [.319, .406], [.504, .512]]) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + .11);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffeaca';
    ctx.lineWidth = .035;
    ctx.beginPath();
    ctx.moveTo(-.071, .415);
    ctx.lineTo(-.071, .105);
    ctx.stroke();
    ctx.rotate(.07);
    const cuff = ctx.createLinearGradient(0, .89, 0, 1.174);
    cuff.addColorStop(0, '#94d9bd');
    cuff.addColorStop(.36, '#37a28d');
    cuff.addColorStop(1, '#086456');
    ctx.fillStyle = cuff;
    ctx.beginPath();
    ctx.roundRect(-.016, .89, .681, .286, .126);
    ctx.strokeStyle = '#422f25';
    ctx.lineWidth = .052;
    ctx.stroke();
    ctx.fill();
    ctx.lineWidth = .014;
    ctx.setLineDash([.04, .04]);
    ctx.strokeStyle = '#fff1c8';
    ctx.beginPath();
    ctx.roundRect(.024, .945, .602, .169, .086);
    ctx.stroke();
    drawPatch(ctx, sprites, 'star', .34, 1.026, .256, -.08);
  });
}

export function point(ctx: Paint, glove: HTMLCanvasElement, m: Move, age: number, calm: boolean) {
  const dx = col(m.b) - col(m.a), dy = row(m.b) - row(m.a);
  const phase = age % 2.32;
  const fade = calm ? 1 : ease(phase / .22) * (1 - ease((phase - 1.48) / .34));
  const p = calm ? 0 : ease((phase - .4) / .78);
  const x = col(m.a) + .5 + p * dx, y = row(m.a) + 1.5 + p * dy;
  const hand = col(m.a) > (SIDE >> 1) || dx < 0 ? -1 : 1;
  // 方向线位于两片之间，留出两端的实物。每次演示都提手再回去，不反向拖第二次。
  ctx.save();
  ctx.translate(col(m.a) + .5 + dx * .5 - (dy ? hand * .125 : 0),
    row(m.a) + 1.5 + dy * .5 - (dx ? .1 : 0));
  ctx.rotate(Math.atan2(dy, dx));
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-.22, 0);
  ctx.lineTo(.19, 0);
  ctx.moveTo(.054, -.124);
  ctx.lineTo(.19, 0);
  ctx.lineTo(.054, .124);
  ctx.strokeStyle = '#4b291cdb';
  ctx.lineWidth = .116;
  ctx.stroke();
  ctx.strokeStyle = '#fff5cc';
  ctx.lineWidth = .073;
  ctx.stroke();
  ctx.restore();
  if (fade <= 0) return;
  const press = calm ? 0 : ease((phase - .15) / .21) * (1 - ease((phase - 1.22) / .26));
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(x + (dy ? .155 : .025) * hand, y + .14 + .09 * (1 - press));
  ctx.scale(hand, 1);
  ctx.rotate(dy ? -.38 : -.19);
  const size = .93 - .096 * press;
  ctx.scale(size, size);
  ctx.drawImage(glove, -.59, -.13, 1.4, 1.6);
  ctx.restore();
}
