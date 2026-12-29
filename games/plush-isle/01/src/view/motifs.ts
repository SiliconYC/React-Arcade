import { adjacent, col, row, SIDE, swappedCell, type Patch, type Move } from '../game/board';
import { type Journey, unravel } from '../game/flight';
import type { Goals } from '../game/pocket';
import type { Pose } from './pins';
import { clamp, drawPatch, ease, type Paint, type Sprites } from './sprites';

function tag(ctx: Paint, x: number, y: number, w: number, h: number, color: string, shade: string) {
  const edge = (inset: number, offset = 0) => {
    ctx.beginPath();
    ctx.roundRect(x - w / 2 + inset, y - h / 2 + inset + offset,
      w - 2 * inset, h - 2 * inset, h * .44);
  };
  edge(0, .04);
  ctx.fillStyle = '#59321cb0';
  ctx.fill();
  edge(0);
  const cloth = ctx.createLinearGradient(x, y - h / 2, x, y + h / 2);
  cloth.addColorStop(0, color);
  cloth.addColorStop(1, shade);
  ctx.fillStyle = cloth;
  ctx.fill();
  edge(.06);
  ctx.strokeStyle = '#fff0c3ce';
  ctx.lineWidth = .018;
  ctx.setLineDash([.052, .045]);
  ctx.stroke();
  ctx.setLineDash([]);
}

// 保持图标固定在上沿，玩家换完一手能立即看到绣片的滑动方向和还缺几枚。
function arrow(ctx: Paint, x: number, y: number, direction: number, phase: number) {
  ctx.save();
  ctx.translate(x, y);
  tag(ctx, 0, 0, .94, .46, '#72b9a4', '#226b68');
  ctx.translate(direction * phase * .045, 0);
  ctx.scale(direction, 1);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = '#fff5d1';
  ctx.lineWidth = .066;
  for (const x of [-.145, .065]) {
    ctx.beginPath();
    ctx.moveTo(x, -.093);
    ctx.lineTo(x + .11, 0);
    ctx.lineTo(x, .093);
    ctx.stroke();
  }
  ctx.restore();
}

export function ties(ctx: Paint, art: Sprites, game: Journey, poses: ReadonlyMap<number, Pose>) {
  const swap = game.swap;
  for (const { cell: origin, layers } of game.goals.bows) {
    const pose = poses.get(origin);
    if (!pose) continue;
    const pos = swap?.fall ? -1 : swap?.match?.cleared.indexOf(pose.cell) ?? -1;
    const t = pos < 0 ? 0 : ease((swap!.age - swap!.duration - unravel(swap!.match!, pos)) / .24);
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.tilt);
    ctx.scale(pose.size / .935, pose.size / .935);
    ctx.globalAlpha = 1 - t;
    ctx.scale(1 - t, 1 - t);
    for (let k = 0; k < layers; k++) {
      ctx.save();
      if (k) ctx.scale(-1, 1);
      ctx.rotate(-.74);
      ctx.beginPath();
      ctx.moveTo(-.265, -.328);
      ctx.lineTo(.265, -.328);
      ctx.strokeStyle = '#9b3d60';
      ctx.lineWidth = .111;
      ctx.stroke();
      ctx.strokeStyle = '#f794b0';
      ctx.lineWidth = .078;
      ctx.stroke();
      ctx.restore();
    }
    ctx.drawImage(art.bow, -.69, -.66, .88, .88);
    if (layers > 1) ctx.drawImage(art.bow, -.035, -.535, .60, .60);
    ctx.restore();
  }
}

const layers = (g: Goals) => g.bows.reduce((n, b) => n + b.layers, 0);

interface CharmFlight { at: number; from: number; kind: Patch | 'bow'; end: number }

export class Motifs {
  private flights: CharmFlight[] = [];
  private match?: Move;
  private already = new Set<number>();
  private sent = 0;
  private previous?: Goals;
  private age = -5;
  private open = -5;
  constructor(private readonly art: Sprites, private readonly calm: boolean) {}

  clear() { this.flights.length = 0; this.previous = undefined; this.open = this.age = -5; }

  gather(game: Journey, cell: number, color: string) {
    const p = game.level.pocket;
    if (this.calm || !p || !(p.collect || p.bows)) return;
    if (game.swap?.match !== this.match) {
      this.already.clear();
      this.sent = 0;
      this.match = game.swap?.match ?? undefined;
    }
    const half = p.bows?.length && p.collect ? .546 : 0;
    if (p.collect && p.collect[0] === color && this.sent++ < Math.min(3, game.goals.need))
      this.flights.push({ at: game.age, from: cell, kind: p.collect[0], end: -half });
    for (const bow of game.goals.bows) {
      const at = this.match ? swappedCell(bow.cell, this.match.a, this.match.b) : bow.cell;
      if (this.already.has(bow.cell) || (cell !== at && !adjacent(cell, at))) continue;
      this.already.add(bow.cell);
      this.flights.push({ at: game.age, from: at, kind: 'bow', end: half });
    }
  }

  draw(ctx: Paint, game: Journey, trim: number) {
    const { level, goals } = game;
    const p = level.pocket;
    if (!p) return;
    const { left, width } = level;
    const y = level.top + trim - .16;
    const phase = this.calm ? 0 : Math.sin(game.age * 4.2);
    const n = layers(goals);
    if (this.previous !== goals) {
      const before = this.previous && (layers(this.previous) + this.previous.need);
      if (before && before > n + goals.need) {
        this.age = game.age;
        if (!n && !goals.need) this.open = game.age;
      } else if (n || goals.need) this.open = -5;
      this.previous = goals;
    }
    ctx.save();
    if (p.flow !== 'down') {
      for (const side of [-1, 1]) arrow(ctx, left + width * (.5 + side * .316), y,
        p.flow === 'left' ? -1 : p.flow === 'right' ? 1 : side, phase);
    }
    const unlock = n || goals.need ? 0 : ease((game.age - this.open) / .43);
    if (unlock < 1) {
      for (const x of level.mouths) {
        ctx.save();
        ctx.translate(x + .5, SIDE + 1.13 - .24 * unlock);
        ctx.rotate(-unlock * .5);
        ctx.globalAlpha = 1 - unlock;
        ctx.drawImage(this.art.lock, -.39, -.39, .78, .78);
        ctx.restore();
      }
    }
    const both = !!(p.collect && p.bows?.length);
    if (p.collect || p.bows?.length) {
      const bounce = this.calm ? 0 : .09 * Math.sin(Math.PI * clamp((game.age - this.age) / .34));
      ctx.translate(left + width / 2, y);
      ctx.scale(1 + bounce, 1 + bounce);
      tag(ctx, 0, 0, both ? 2.5 : 1.43, .71, unlock ? '#5caa91' : '#a76c5c', unlock ? '#186a60' : '#744136');
      ctx.fillStyle = '#fff1cc';
      ctx.strokeStyle = '#fff1cc';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = '900 .415px Jakarta, sans-serif';
      const count = (x: number, value: number) => {
        if (value) return ctx.fillText(String(value), x, .024);
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.lineWidth = .069;
        ctx.beginPath();
        ctx.moveTo(x - .118, 0);
        ctx.lineTo(x - .024, .098);
        ctx.lineTo(x + .15, -.114);
        ctx.stroke();
      };
      if (p.collect) {
        const x = both ? -.546 : 0;
        drawPatch(ctx, this.art, p.collect[0], x - .18, 0, .56);
        count(x + .26, goals.need);
      }
      if (p.bows?.length) {
        const x = both ? .546 : 0;
        ctx.drawImage(this.art.bow, x - .624, -.42, .88, .88);
        count(x + .26, n);
      }
    }
    ctx.restore();
    if (this.flights.length) {
      this.flights = this.flights.filter(f => game.age - f.at < .51);
      for (const f of this.flights) {
        const t = clamp((game.age - f.at) / .51), s = ease(t), arc = Math.sin(t * Math.PI);
        const x = (col(f.from) + .5) * (1 - s) + (left + width / 2 + f.end - .18) * s;
        const v = (row(f.from) + 1.5) * (1 - s) + y * s;
        ctx.save();
        ctx.globalAlpha = ease(t * 6) * (1 - ease((t - .79) * 5));
        ctx.translate(x + (col(f.from) < (SIDE >> 1) ? .34 : -.34) * arc, v - .55 * arc);
        ctx.rotate(arc * .33);
        const scale = .35 + .28 * arc;
        ctx.scale(scale, scale);
        if (f.kind === 'bow') ctx.drawImage(this.art.bow, -.7, -.7, 1.4, 1.4);
        else drawPatch(ctx, this.art, f.kind, 0, 0, .93);
        ctx.restore();
      }
    }
  }
}
