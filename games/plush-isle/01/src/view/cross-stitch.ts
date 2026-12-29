import type { Color } from '../game/board';
import type { Cross } from '../game/lessons';
import { drawPatch, ease, type Paint, type Sprites } from './sprites';

const palette: Color[] = ['L', 'H', 'P', 'F', 'M', 'C'];
const cycle = 5.4;
const pi = Math.PI;

/** 交点固定在小样中央。T、L 从空出来的那一边交换，十字只能靠落块接成。 */
export function swatch({ color, x: hx, y: vy }: Cross) {
  const colors = palette.filter(c => c !== color);
  const fall = !hx && !vy;
  const sourceX = -hx, sourceY = hx ? 0 : -vy;
  const tiles = [];
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
    if (fall && x === 0 && y === -2) continue;
    const horizontal = y === 0 && Math.abs(x - hx) <= 1;
    const vertical = x === 0 && Math.abs(y - vy) <= 1;
    const kind = horizontal || vertical ? color : colors[(x + y * 2 + 10) % colors.length];
    const move = fall ? Number(x === 0 && (y === 0 || y === -1)) :
      x === 0 && y === 0 ? 1 : x === sourceX && y === sourceY ? -1 : 0;
    tiles.push({ x, y, horizontal, vertical, kind, move, near: Math.max(Math.abs(x), Math.abs(y)) <= 1 });
  }
  return { tiles: tiles.sort((a, b) => a.move - b.move), fall, sourceX, sourceY };
}

/** 用圆头双线和棉线针脚缝出范围。横竖的线头分别从第一枚走到第三枚。 */
export function seam(ctx: Paint, x: number, y: number, width: number, height: number, alpha: number, coral = false) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, .2);
  ctx.strokeStyle = '#09263193';
  ctx.lineWidth = .142;
  ctx.stroke();
  ctx.lineWidth = .102;
  ctx.strokeStyle = coral ? '#f17958' : '#faba58';
  ctx.stroke();
  ctx.lineWidth = .036;
  ctx.strokeStyle = '#fffae8';
  ctx.setLineDash([.086, .086]);
  ctx.stroke();
  ctx.restore();
}

export function trace(ctx: Paint, x: number, y: number, horizontal: boolean, progress: number, opacity: number, count = 3) {
  if (!progress || !opacity) return;
  ctx.save();
  ctx.translate(x, y);
  if (!horizontal) ctx.rotate(pi / 2);
  // 沿连线的外缘缝过去，中途不画横穿绣片的短边。
  ctx.beginPath();
  ctx.rect(-count / 2 - .07, -.62, (count + .14) * progress, 1.24);
  ctx.clip();
  seam(ctx, 0, 0, count - .08, .92, opacity);
  ctx.restore();
}

export function confetti(ctx: Paint, art: Sprites, t: number) {
  if (t <= 0 || t >= 1) return;
  ctx.save();
  ctx.globalAlpha = 1 - ease((t - .58) / .42);
  for (let i = 0; i < 24; i++) {
    const a = i * pi / 12 + .12;
    const r = (.22 + 1.42 * (1 - (1 - t) ** 3)) * (.8 + (i * 13 % 7) / 20);
    const x = Math.cos(a) * r, y = Math.sin(a) * r - .24 * Math.sin(t * pi) + .23 * t * t;
    if (i % 4 === 0) drawPatch(ctx, art, 'star', x, y, .26 * Math.sin(pi * t), 3 * t + a);
    else {
      ctx.fillStyle = ['#ffd995', '#ffa286', '#fff9dc'][i % 3];
      ctx.beginPath();
      ctx.ellipse(x, y, .026, .071, a + t * 5, 0, 2 * pi);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function crossFilm(canvas: HTMLCanvasElement, art: Sprites, cross: Cross) {
  const ctx = canvas.getContext('2d')!;
  const { tiles, fall, sourceX, sourceY } = swatch(cross);
  const u = canvas.width / 5;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  ctx.setTransform(u, 0, 0, u, 2.5 * u, 2.5 * u);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.imageSmoothingQuality = 'high';

  function draw(clock: number) {
    const calm = motion.matches;
    // 减少动态效果时依次定格在成组、交点和范围三帧，保留完整因果。
    const t = calm ? (clock < 1.65 ? 1.76 : clock < 3.42 ? 2.64 : 3.43) : clock;
    const progress = (start: number, duration: number) => ease((t - start) / duration);
    const exchange = progress(.54, .56);
    const puff = progress(2.76, .49);
    const reset = progress(4.76, .59);
    const tracing = 1 - progress(2.75, .34);
    const h = progress(1.12, .61), v = progress(1.83, .61);
    ctx.clearRect(-2.5, -2.5, 5, 5);
    for (const tile of tiles) {
      const { x, y, horizontal, vertical, near, move, kind } = tile;
      const center = !x && !y;
      const line = horizontal || vertical;
      const distance = Math.hypot(x, y);
      const remove = line || near ? progress(3.57 + distance * .115, .42) : 0;
      const lift = Math.sin(exchange * pi);
      const at = move * (1 - exchange);
      const px = x + sourceX * at + sourceY * move * lift * .13;
      const py = y + (fall ? -at : sourceY * at - sourceX * move * lift * .13);
      const focus = line || move && t < 1.05 ? 1 : near ? .52 + .48 * puff : .28;
      const emphasis = center ? Math.sin(progress(2.36, .91) * pi) :
        Math.sin(progress(horizontal ? 1.06 + (x - cross.x + 1) * .2 : 1.8 + (y - cross.y + 1) * .2, .53) * pi);
      const size = (line ? .85 : .77) + (line ? emphasis * (center ? .18 : .08) : 0) + move * lift * .07;
      ctx.globalAlpha = .86 * (1 - remove + (line || near ? reset : 0));
      ctx.drawImage(art.tile, x - .5, y - .5, 1, 1);
      ctx.globalAlpha = focus * (1 - remove);
      if (remove < 1) drawPatch(ctx, art, kind, px, py, size * (1 + .13 * Math.sin(remove * pi * 2) - remove), .3 * remove);
      if (reset && (line || near)) {
        ctx.globalAlpha = (line || move ? 1 : .52) * reset;
        drawPatch(ctx, art, kind, x + sourceX * move, y + (fall ? -move : sourceY * move), size * (.8 + .2 * reset));
      }
    }
    ctx.globalAlpha = 1;
    if (t < 1.1) {
      const p = fall ? 1 : 0;
      seam(ctx, sourceX * (1 - exchange), (sourceY - p) * (1 - exchange), .94, .94, 1 - exchange);
    }
    trace(ctx, cross.x, 0, true, h, tracing);
    trace(ctx, 0, cross.y, false, v, tracing);
    const ring = progress(2.33, .29) * (1 - progress(4.52, .39));
    seam(ctx, 0, 0, .95 + 2 * puff, .95 + 2 * puff, ring, true);
    if (!calm) confetti(ctx, art, (t - 3.61) / .94);
  }
  let start = 0, id = 0, prior = -1;
  function tick(now: number) {
    if (!start) start = now;
    const elapsed = ((now - start) / 1000) % cycle;
    const frame = motion.matches ? (elapsed < 1.65 ? 0 : elapsed < 3.42 ? 1 : 2) : Math.floor(elapsed * 60);
    if (prior !== frame) draw(elapsed);
    prior = frame;
    id = requestAnimationFrame(tick);
  }
  draw(0);
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}
