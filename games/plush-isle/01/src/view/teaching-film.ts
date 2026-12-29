import { items } from '../game/items';
import type { Point, Swatch } from '../game/teaching';
import { confetti, seam, trace } from './cross-stitch';
import { mitten } from './guide';
import { badge } from './pins';
import { drawPatch, ease, type Paint, type Sprites } from './sprites';

const pi = Math.PI;
const tween = (a: number, b: number, p: number) => a + (b - a) * p;
const between = (a: Point, b: Point, p: number): Point => ({ x: tween(a.x, b.x, p), y: tween(a.y, b.y, p) });
const middle = (points: Point[]) => between(points[0], points[points.length - 1], .5);
const length = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
type Stitch = { origin: Point; target: Point; start: number; reach: number; arc: number; star: boolean };

/** 织线沿二次曲线逐渐拉长，星星始终落在针尖。最后一小截留给绣片本身。 */
function thread(ctx: Paint, art: Sprites, s: Stitch, t: number, bigStar: boolean) {
  const p = ease((t - s.start) / (s.reach - s.start));
  const fade = 1 - ease((t - s.reach - .15) / .34);
  if (!p || !fade) return;
  const { origin: a, target: b, arc } = s;
  const tip = between(a, b, p);
  tip.y -= 2 * arc * (1 - p) * p;
  const control = between(a, b, p / 2);
  control.y -= arc * p;
  ctx.save();
  ctx.globalAlpha = .95 * fade;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(control.x, control.y, tip.x, tip.y);
  ctx.strokeStyle = '#5b302894';
  ctx.lineWidth = .101;
  ctx.stroke();
  ctx.strokeStyle = s.star ? '#f9b243' : '#f3885d';
  ctx.lineWidth = .072;
  ctx.stroke();
  ctx.strokeStyle = '#fff5cd';
  ctx.lineWidth = .029;
  ctx.setLineDash([.071, .075]);
  ctx.stroke();
  ctx.setLineDash([]);
  if (s.star) drawPatch(ctx, art, 'star', tip.x, tip.y, (bigStar ? .63 : .37) + .11 * Math.sin(p * pi), p * 2.56);
  else {
    ctx.fillStyle = '#fff2bc';
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, .066, 0, pi * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 不同绣样用不同的出线时序。按触发先后，接力要等第一枚的线到达才启动下一枚。 */
function stitches(sample: Swatch) {
  const { id, at, run, pin, to, next, extra } = sample;
  const targets = new Map<number, Stitch>();
  function reach(from: Point, cells: number[], item: string | undefined, relay: boolean) {
    const star = !item;
    for (const cell of cells) {
      const target = at(cell);
      const distance = length(from, target);
      const delay = item === 'prism' ? (2 - Math.abs(target.x - from.x)) * .108 :
        item === 'anchor' ? (target.y - from.y - 2) * .15 : 0;
      const start = (relay ? .72 : 2.21) + delay;
      const span = item === 'anchor' || star && id === 'shape:square' ? .8 :
        Math.min(.84, .36 + .16 * distance);
      const arc = id === 'shape:square' ? .95 : item === 'horseshoe' || id === 'shape:prism' ? .4 : .08;
      targets.set(cell, { origin: from, target, start, reach: start + span, arc, star });
    }
  }
  reach(pin ? at(to) : middle(run.map(at)), extra, pin?.item, !!next);
  if (next) reach(at(next.cell), next.extra, next.item, false);
  return targets;
}

function fabricPin(ctx: Paint, label: HTMLCanvasElement, pos: Point, raised: number, remove: number, ripple: number) {
  if (remove >= 1) return;
  ctx.save();
  ctx.translate(pos.x + .178 * (1 - raised), pos.y + .175 - .223 * raised);
  ctx.rotate(-.16 * raised + .09 * ripple);
  ctx.globalAlpha = 1 - remove;
  const radius = (.336 + .14 * raised + .04 * ripple) * (1 - remove);
  ctx.drawImage(label, -radius, -radius, 2 * radius, 2 * radius);
  ctx.restore();
}

function makeFrame(canvas: HTMLCanvasElement, art: Sprites, sample: Swatch) {
  const ctx = canvas.getContext('2d')!;
  const { at, size, tiles, from, to, run, pin, next, id } = sample;
  const unit = canvas.width / size;
  ctx.setTransform(unit, 0, 0, unit, canvas.width / 2, canvas.height / 2);
  ctx.imageSmoothingQuality = 'high';
  ctx.lineJoin = ctx.lineCap = 'round';
  const source = at(from), target = at(to);
  const midpoint = middle(run.map(at));
  const labels = [pin, next].flatMap(f => !f || f.item === 'bloom' ? [] :
    [{ cell: f.cell, image: badge(art.charms, items[f.item].icon) }]);
  const glove = next ? undefined : mitten(art);
  const paths = stitches(sample);
  const fly = id === 'shape:square';
  const rainbow = id === 'shape:prism';
  const line = id === 'shape:row' || id === 'shape:column';
  const bloom = id === 'item:bloom';
  const drift = (cell: number) => cell === to ? 1 : cell === from ? -1 : 0;
  const foreground = tiles.filter(tile => Math.max(Math.abs(tile.x), Math.abs(tile.y)) < size / 2)
    .sort((a, b) => drift(a.cell) - drift(b.cell));
  const carrier = foreground.find(s => s.cell === to)!.kind;
  const calmFrames = next ? [.48, 1.64, 2.19, 3.22] : [.48, 1.91, 2.58, 3.32];

  return (seconds: number, calm: boolean) => {
    const t = calm ? calmFrames[Math.floor(seconds / 1.4)] : seconds;
    const p = (begin: number, duration: number) => ease((t - begin) / duration);
    const swap = p(.67, .61);
    const lift = Math.sin(pi * swap);
    const reset = p(5.03, .54);
    const rise = (cell: number) => p(next && cell === to ? .2 : 1.86, .38);
    const pop = (cell: number) => {
      const stitch = paths.get(cell);
      if (!stitch && !run.includes(cell)) return 0;
      return p(stitch ? 3.74 + Math.max(0, stitch.reach - 1) * .14 : 3.68, .45);
    };
    const position = (cell: number): Point => {
      const { x, y } = at(cell);
      const d = drift(cell);
      const dx = source.x - target.x, dy = source.y - target.y;
      return { x: x + d * (dx * (1 - swap) + .17 * lift * dy), y: y + d * (dy * (1 - swap) - .17 * lift * dx) };
    };
    ctx.clearRect(-size / 2, -size / 2, size, size);
    for (const { x, y, cell } of foreground) {
      ctx.globalAlpha = .9 * (1 - pop(cell) + reset);
      ctx.drawImage(art.tile, x - .5, y - .5, 1, 1);
    }
    for (const { cell, kind } of foreground) {
      const index = run.indexOf(cell);
      const stitch = paths.get(cell);
      const important = index >= 0 || cell === from || next?.cell === cell;
      const nearby = stitch ? p(stitch.reach - .26, .33) * (1 - reset) : 0;
      const warm = important ? cell === from && !next ? 1 - .66 * swap : 1 :
        (rainbow || pin?.item === 'horseshoe') && kind === carrier ? .7 : .3;
      const fading = pop(cell);
      const here = position(cell);
      const point = stitch && pin?.item === 'horseshoe' && !next ? between(here, target, fading) : here;
      const tap = Math.sin(pi * p(index >= 0 ? 1.23 + index * .09 : (stitch?.reach ?? 0) - .12, .43));
      const bounce = index >= 0 || stitch ? tap * .115 : 0;
      const side = (index >= 0 ? .846 : .784) + bounce + .064 * lift * drift(cell);
      ctx.globalAlpha = Math.max(warm, nearby) * (1 - fading) * (cell === from ? 1 - reset : 1);
      if (fading < 1) drawPatch(ctx, art, kind, point.x, point.y,
        side * (1 - fading + .088 * Math.sin(2 * pi * fading)), fading * .34);
      if (reset && (fading || cell === from)) {
        const start = cell === to ? source : cell === from ? target : here;
        ctx.globalAlpha = (important ? 1 : warm) * reset;
        drawPatch(ctx, art, kind, start.x, start.y, side * (.84 + .16 * reset));
      }
    }
    ctx.globalAlpha = 1;
    if (t < 1.29 && !next) {
      const here = position(to);
      seam(ctx, here.x, here.y, .93, .93, 1 - swap);
    }
    const framed = 1 - p(3.65, .44);
    if (next || bloom) {
      seam(ctx, target.x, target.y, .94, .94, p(next ? .05 : 1.27, .32) * framed);
    } else if (fly) {
      seam(ctx, midpoint.x, midpoint.y, 1.94, 1.94, p(1.26, .34) * framed);
    } else {
      trace(ctx, midpoint.x, midpoint.y, at(run[0]).y === at(run[1]).y, p(1.27, .62),
        framed * (line ? 1 - p(2.54, .46) : 1), run.length);
    }
    if (line) {
      const width = run.length - .08 + 2 * p(2.2, .67);
      seam(ctx, midpoint.x, midpoint.y, id === 'shape:row' ? width : .92, id === 'shape:column' ? width : .92,
        p(2.31, .36) * (1 - p(4.42, .39)), true);
    } else if (bloom) {
      const range = .94 + 2 * p(2.18, .67);
      seam(ctx, target.x, target.y, range, range, p(2.2, .25) * (1 - p(4.46, .41)), true);
    } else {
      for (const [cell, s] of paths) {
        const a = p(s.reach - .12, .25) * (1 - p(4.48, .35));
        const pt = at(cell);
        seam(ctx, pt.x, pt.y, .91, .91, a, true);
      }
      for (const cell of sample.overlap ?? []) {
        const a = at(cell);
        seam(ctx, a.x, a.y, .91, .91, p(2.61, .25) * (1 - p(4.48, .35)), true);
      }
    }
    for (const s of paths.values()) thread(ctx, art, s, t, fly);
    if (!pin && (fly || rainbow) && t > 1.73 && t < 2.45) {
      const scale = p(1.73, .4) * (1 - p(2.21, .24));
      if (scale > 0) drawPatch(ctx, art, 'star', midpoint.x, midpoint.y, (fly ? .83 : .6) * scale, -.36 * scale);
    }
    for (const { cell, image } of labels) {
      const raised = rise(cell);
      const pulse = Math.sin(pi * raised);
      fabricPin(ctx, image, position(cell), raised, pop(cell), pulse);
      if (reset) fabricPin(ctx, image, cell === to ? source : at(cell), 0, 1 - reset, 0);
    }
    if (glove && t < 1.58 && !calm) {
      const pos = position(to);
      ctx.save();
      ctx.globalAlpha = p(.04, .3) * (1 - p(1.25, .29));
      ctx.translate(pos.x - .14, pos.y + .13 - .07 * p(.36, .23));
      ctx.scale(-.78, .78);
      ctx.rotate(-.21);
      ctx.drawImage(glove, -.59, -.13, 1.4, 1.6);
      ctx.restore();
    }
    if (!calm && t > 3.69 && t < 4.82) {
      ctx.save();
      const focus = next ? at(next.cell) : pin ? target : midpoint;
      ctx.translate(focus.x, focus.y);
      confetti(ctx, art, (t - 3.7) / .97);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };
}

/** 独立时钟。教学暂停、重播、切页或标签页隐藏都不会推进真实棋局。 */
export function teachingFilm(canvas: HTMLCanvasElement, art: Sprites, swatch: Swatch) {
  const draw = makeFrame(canvas, art, swatch);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let seconds = 0, prior = -1, request = 0, frame = -1;
  function tick(now: number) {
    if (prior >= 0 && !document.hidden) seconds = (seconds + Math.min(.16, (now - prior) / 1000)) % 5.6;
    prior = now;
    const next = motion.matches ? -2 - Math.floor(seconds / 1.4) : Math.floor(seconds * 60);
    if (next !== frame) draw(seconds, motion.matches);
    frame = next;
    request = requestAnimationFrame(tick);
  }
  function play(restart = false) {
    cancelAnimationFrame(request);
    if (restart) seconds = 0;
    prior = frame = -1;
    draw(seconds, motion.matches);
    request = requestAnimationFrame(tick);
  }
  const pause = () => cancelAnimationFrame(request);
  play();
  return { play, pause };
}
