import { SIDE, adjacent, col, row, type Board } from '../game/board';
import { layer, type Paint } from './sprites';

// 扣耳从背板上的针孔穿出，落在绣片正面。三种状态共用同一对针孔，不跟着绣片平移。
export function loops(state: 'fastened' | 'loose' | 'taut') {
  return layer(180, 72, ctx => {
    ctx.scale(180, 180);
    const taut = state === 'taut', loose = state === 'loose';
    const dye = ctx.createLinearGradient(0, .04, 0, .24);
    dye.addColorStop(0, taut ? '#ffac39' : '#276d6b');
    dye.addColorStop(.27, taut ? '#fffcd1' : '#c4ddbd');
    dye.addColorStop(.65, taut ? '#ffd951' : '#8dc5b5');
    dye.addColorStop(1, taut ? '#ed8c2d' : '#46877b');
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.roundRect(.165, .027, .67, .077, .038);
    ctx.fillStyle = '#143945';
    ctx.fill();
    ctx.strokeStyle = '#81c6b087';
    ctx.lineWidth = .016;
    ctx.stroke();
    for (const side of [-1, 1]) {
      const x = .5 + side * .245;
      ctx.beginPath();
      ctx.ellipse(x, .067, .058, .033, 0, 0, 2 * Math.PI);
      ctx.fillStyle = '#00212a';
      ctx.fill();
      ctx.strokeStyle = '#9cd5ba80';
      ctx.lineWidth = .013;
      ctx.stroke();
      const dx = side * (loose ? .093 : .023);
      const y = loose ? .11 : taut ? .259 : .221;
      ctx.beginPath();
      ctx.moveTo(x, .067);
      ctx.bezierCurveTo(x, .05, x + dx, y - .065, x + dx, y);
      ctx.strokeStyle = '#142128a8';
      ctx.lineWidth = .098;
      ctx.stroke();
      ctx.strokeStyle = dye;
      ctx.lineWidth = .072;
      ctx.stroke();
      ctx.strokeStyle = taut ? '#ffffe4' : '#fff7ddaf';
      ctx.lineWidth = .013;
      ctx.stroke();
    }
  });
}

// 相邻的空位拼成同一只深色布袋，仅沿仍有扣座的外缘缝一圈，不在砂路中间画假隔板。
export function recess(ctx: Paint, board: Board, i: number) {
  ctx.save();
  ctx.translate(col(i) + .5, row(i) + 1.5);
  ctx.fillStyle = '#001d2d70';
  ctx.fillRect(-.5, -.5, 1, 1);
  const shade = ctx.createLinearGradient(0, -.5, 0, -.29);
  shade.addColorStop(0, '#001821e6');
  shade.addColorStop(1, '#00182100');
  for (const step of [-SIDE, 1, SIDE, -1]) {
    if (adjacent(i, i + step) && board[i + step] !== '.') {
      ctx.fillStyle = shade;
      ctx.fillRect(-.5, -.5, 1, .21);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-.49, -.46);
      ctx.lineTo(.49, -.46);
      ctx.strokeStyle = step === SIDE ? '#71c1abcc' : '#459790ba';
      ctx.lineWidth = .058;
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([.084, .115]);
      ctx.strokeStyle = '#ffe3a9c4';
      ctx.lineWidth = .021;
      ctx.stroke();
      ctx.restore();
    }
    ctx.rotate(Math.PI / 2);
  }
  ctx.restore();
}

// 线脚画在绣片正面。暗色针孔压住底色，短针保留材质，不用发光描边。
export function seam(kind: 'pick' | 'match') {
  return layer(192, 192, ctx => {
    const pick = kind === 'pick';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.roundRect(12, 12, 168, 168, 34);
    ctx.strokeStyle = '#182e35a6';
    ctx.lineWidth = pick ? 19 : 16;
    ctx.shadowColor = '#092127ad';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = pick ? 15 : 12;
    ctx.strokeStyle = pick ? '#bd8055' : '#986241';
    ctx.stroke();
    ctx.setLineDash(pick ? [27, 17.5] : [15, 16.2]);
    ctx.strokeStyle = pick ? '#fff4d1' : '#ffdc8b';
    ctx.lineWidth = pick ? 10 : 8;
    ctx.stroke();
    ctx.translate(0, -1.8);
    ctx.strokeStyle = '#fff6dd94';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  });
}

/** 一小截奶油色线头指向能成线的方向，停在邻格时收紧。 */
export function notch(ctx: Paint, a: number, b: number, active: boolean) {
  ctx.save();
  ctx.translate(col(a) + .5, row(a) + 1.5);
  ctx.rotate(Math.atan2(row(b) - row(a), col(b) - col(a)));
  ctx.beginPath();
  ctx.moveTo(.51, -.105);
  ctx.lineTo(.611, 0);
  ctx.lineTo(.51, .105);
  ctx.lineWidth = .102;
  ctx.strokeStyle = '#432818cc';
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = active ? '#ffdb63' : '#fff9da';
  ctx.lineWidth = .055;
  ctx.stroke();
  ctx.restore();
}
