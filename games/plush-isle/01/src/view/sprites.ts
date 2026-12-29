import type { Art } from '../art';
import type { Patch } from '../game/board';

export type Paint = CanvasRenderingContext2D;
export function layer(w: number, h: number, paint: (ctx: Paint) => void) {
  const surface = document.createElement('canvas');
  surface.width = w;
  surface.height = h;
  const ctx = surface.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  paint(ctx);
  return surface;
}

function patch(img: HTMLImageElement, sx: number, sy: number, w: number, h: number, size: number, aspect = h / w) {
  // 把缝线、边缘绒毛与投影一起缓存，避免给每颗棋子重复做实时模糊。
  return layer(224, 224, ctx => {
    const width = 160 * size;
    const height = width * aspect;
    ctx.shadowColor = '#041a21bf';
    ctx.shadowOffsetY = 10;
    ctx.shadowOffsetX = 2;
    ctx.shadowBlur = 9;
    ctx.drawImage(img, sx / 1254 * img.width, sy / 1254 * img.height, w / 1254 * img.width,
      h / 1254 * img.height, 112 - width / 2, 109 - height / 2, width, height);
  });
}

function glass(kind: number) {
  return layer(40, 40, ctx => {
    const amber = ['#ee8b0b', '#ffc13c', '#cd650f'][kind % 3];
    const hue = ctx.createRadialGradient(22, 15, 1, 20, 20, 18);
    hue.addColorStop(0, amber);
    hue.addColorStop(.58, ['#e88305', '#ec9808', '#f49919'][kind % 3]);
    hue.addColorStop(.78, '#ffba26');
    hue.addColorStop(.93, '#ffdf6f');
    hue.addColorStop(1, '#d68608');
    ctx.fillStyle = hue;
    ctx.beginPath();
    ctx.ellipse(20, 20, 17.7, 17.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff2aaa3';
    ctx.beginPath();
    ctx.ellipse(13, 11, 5.6, 3.2, -.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbe5a0';
    ctx.beginPath();
    ctx.arc(27, 27, 3.3, 0, 2 * Math.PI);
    ctx.fill();
  });
}

export function sprites(art: Art) {
  const patches: Record<Patch | 'star', HTMLCanvasElement> = {
    H: patch(art.patches, 55, 85, 555, 490, .99),
    F: patch(art.patches, 650, 62, 550, 516, .985),
    L: patch(art.patches, 51, 692, 561, 463, .99),
    P: patch(art.loom, 39, 96, 562, 481, .99),
    M: patch(art.crescent, 47, 8, 558, 596, .89),
    C: patch(art.crescent, 616, 86, 635, 448, 1.01),
    // 绣扣图集中最后一枚有八瓣和笑脸。独立绣片直接用整朵，不再套角标。
    B: patch(art.charms, 1254 * .75, 1254 * 2 / 3, 1254 / 4, 1254 / 3, .98, 1),
    star: patch(art.patches, 656, 665, 540, 498, 1),
  };
  const bow = patch(art.crescent, 0, 690, 626, 538, 1);
  const lock = patch(art.crescent, 673, 636, 506, 609, .86);
  const tile = layer(160, 160, ctx => {
    const plush = ctx.createLinearGradient(70, 0, 90, 160);
    plush.addColorStop(0, '#e3ffff3d');
    plush.addColorStop(.04, '#cffefb18');
    plush.addColorStop(.78, '#00374413');
    plush.addColorStop(.97, '#00172055');
    plush.addColorStop(1, '#00172299');
    ctx.fillStyle = plush;
    ctx.strokeStyle = '#041b2580';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(.5, .5, 159, 159, 22);
    ctx.fill();
    ctx.stroke();
  });
  const faces = [0, 1, 2].map(row => layer(768, 366, ctx => {
    ctx.drawImage(art.storm, 0, row * 384, 768, 366, 0, 0, 768, 366);
    const edge = ctx.createLinearGradient(0, 291, 0, 345);
    edge.addColorStop(0, '#fff');
    edge.addColorStop(1, '#fff0');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 768, 366);
  }));
  const wheel = patch(art.loom, 617, 40, 598, 598, 1);
  const door = patch(art.loom, 8, 728, 594, 434, 1);
  return { ...art, patches, bow, lock, wheel, door, tile, faces, beads: [glass(0), glass(1), glass(2)] };
}

export type Sprites = ReturnType<typeof sprites>;
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

export function drawPatch(ctx: Paint, sprites: Sprites, kind: Patch | 'star', x: number, y: number, size: number, tilt = 0) {
  const edge = size * 1.4;
  ctx.save();
  ctx.translate(x, y);
  if (tilt) ctx.rotate(tilt);
  ctx.drawImage(sprites.patches[kind], -edge / 2, -edge / 2, edge, edge);
  ctx.restore();
}

export function glint(ctx: Paint, x: number, y: number, radius: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  ctx.fillStyle = '#fffced';
  ctx.beginPath();
  ctx.moveTo(0, -1.2);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(.09, -.09, 1.2, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}
