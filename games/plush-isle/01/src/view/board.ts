import { COUNT, SIDE, adjacent, col, isPatch, row, swappedCell } from '../game/board';
import { demonstration, targets, threadAt } from '../game/feedback';
import { mitten, point } from './guide';
import { movement, gust, looseTiles, sew } from './falling';
import { Motifs, ties } from './motifs';
import { pinPainter, type Pose } from './pins';
import { indirect, Journey, POP_SECONDS, unravel } from '../game/flight';
import { GRAIN, type Grain, type Mouth } from '../game/sand';
import type { Gesture } from './gesture';
import { clamp, drawPatch, ease, glint, type Paint, type Sprites } from './sprites';
import { sack, unfold } from './sack';
import { loops, notch, seam } from './stitches';
import { cuffs, folds, rigging } from './rigging';

const xOf = (i: number) => col(i) + .5;
const yOf = (i: number) => row(i) + 1.5;
const colors: Record<string, string> = { H: '#ff6c5a', L: '#c1df5c', F: '#84d2ff', P: '#e4a2ff', M: '#ffcb47', C: '#fff9e3', B: '#ffc051' };

interface Particle {
  x: number; y: number; vx: number; vy: number; age: number; life: number;
  color: string; grain?: Grain;
}

export class BoardPainter {
  private texture?: HTMLCanvasElement;
  private lips?: Mouth[];
  private state = '';
  private pixels = 0;
  private flush = false;
  private stars: Grain[] = [];
  private particles: Particle[] = [];

  private fixed = loops('fastened');
  private raised = loops('loose');
  private taut = loops('taut');
  private pickSeam = seam('pick');
  private matchSeam = seam('match');
  private readonly motifs: Motifs;
  private readonly hand: HTMLCanvasElement;
  private readonly drawPins: ReturnType<typeof pinPainter>;

  constructor(private images: Sprites, private readonly calm: boolean) {
    this.hand = mitten(images);
    this.motifs = new Motifs(images, calm);
    this.drawPins = pinPainter(images, calm);
  }

  burst = (i: number, kind: string, game?: Journey) => {
    if (this.calm) return;
    if (game) this.motifs.gather(game, i, kind);
    for (let j = 0; j < 14; j++) {
      const angle = (j + Math.random()) * Math.PI / 8;
      const velocity = 1.1 + Math.random() * 2.35;
      this.particles.push({
        x: xOf(i), y: yOf(i), vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - 1,
        age: 0, life: .36 + .29 * Math.random(), color: j % 4 ? colors[kind] : '',
      });
    }
  };

  spill = (g: Grain) => {
    this.particles.push({
      x: (g.x + .5 + g.dx) / GRAIN, y: SIDE + 1.01, vx: g.dx * 2.55, vy: 3.9 + g.kind * .38,
      age: 0, life: .72, color: '', grain: g,
    });
  };

  clear() { this.particles.length = 0; this.motifs.clear(); }

  step(dt: number) {
    let keep = 0;
    for (const p of this.particles) {
      p.age += dt;
      if (p.age > p.life) continue;
      p.x += dt * p.vx;
      p.y += dt * p.vy;
      p.vy += dt * (p.grain ? 13 : 7.9);
      this.particles[keep++] = p;
    }
    this.particles.length = keep;
  }

  private effects(ctx: Paint) {
    for (const p of this.particles) {
      const t = p.age / p.life;
      ctx.globalAlpha = 1 - ease((t - .43) / .57);
      if (p.grain) {
        const g = p.grain;
        if (g.star) drawPatch(ctx, this.images, 'star', p.x, p.y, .28, t * 6);
        else {
          const w = (1 - t * .5) * .17;
          ctx.drawImage(this.images.beads[g.kind % 3], p.x - w / 2, p.y - w / 2, w, w);
        }
      } else if (p.color) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, .055 * (1 - t * .69), .028, t * 10 + p.vx, 0, 2 * Math.PI);
        ctx.fill();
      } else glint(ctx, p.x, p.y, .12 * Math.sin(t * Math.PI));
    }
    ctx.globalAlpha = 1;
  }

  private sand(ctx: Paint, game: Journey, blend: number, trim: number) {
    this.stars.length = 0;
    ctx.save();
    ctx.beginPath();
    const { left, top, width, height } = game.level;
    ctx.roundRect(left, top + trim, width, height + 1.09 - trim, this.flush ? 0 : [.225, .225, 0, 0]);
    ctx.clip();
    const grains = game.sand.grains;
    const project = (y: number) => y + Math.max(0, top + 1 - y) * trim;
    for (let i = 0; i < grains.length; i++) {
      const g = grains[i];
      if (g.escaped) continue;
      const x = (g.px + (g.x - g.px) * blend + .5 + g.dx) / GRAIN;
      const y = project((g.py + (g.y - g.py) * blend + .5 + g.dy) / GRAIN);
      const size = (1.44 + g.kind * .058 - Math.min(.32, g.speed * .16)) / GRAIN;
      ctx.drawImage(this.images.beads[g.kind % 3], x - size / 2, y - size / 2, size, size);
      if (g.star) this.stars.push(g);
      if (!this.calm && i % 31 === 8) {
        const k = Math.sin(game.age * 4.3 + i * .924);
        if (k > .79) glint(ctx, x - .02, y - .03, (k - .79) * .49);
      }
    }
    for (const g of this.stars) {
      const x = (g.px + (g.x - g.px) * blend + .5) / GRAIN;
      const y = project((g.py + (g.y - g.py) * blend + .5) / GRAIN);
      drawPatch(ctx, this.images, 'star', x, y, game.level.pocket ? .57 : .405, Math.sin(g.y * .26 + g.x * .2) * .3);
    }
    ctx.restore();
  }

  private tiles(ctx: Paint, game: Journey, input: Gesture) {
    const drag = input.moving;
    const { last } = game;
    const swap = game.swap?.fall ? null : game.swap;
    const board = game.swap?.fall?.wave.match.after ?? game.board;
    if (game.level.falling) looseTiles(ctx, this.images, game, this.calm);
    const a = swap?.a ?? drag?.a ?? -1, b = swap?.b ?? drag?.b ?? -1;
    const selected = input.origin;
    const help = input.active || drag ? undefined : demonstration(game, selected);
    const pointing = !!help && game.guideAge >= 0;
    const pulse = this.calm ? .5 : .5 + .5 * Math.sin(game.age * 5.5);
    const since = last ? game.age - last.at : Infinity;
    const pulled = this.calm ? 0 : 1 - ease((since - .37) / .45);
    // 先看道具作用范围，再按原来的十字手势换位。手指一动，立即切换为真实交换的预演。
    const thread = !drag && !input.active ? threadAt(game, selected) : undefined;
    const sample = input.preview ?? (pointing ? help : thread);
    const preview = input.preview?.cleared;
    // 手停下来先让受压的扣耳轻沉，留出观察砂堆的时间，再给出可操作的手势。
    const weight = game.level.route && !this.calm && !input.active && selected < 0 &&
      game.playable && !game.manualHint && game.idle > 3 && game.idle < 4.27 ?
      Math.sin((game.idle - 3) * Math.PI * 2 / 1.27) ** 2 : 0;
    const marks: Array<[number, HTMLCanvasElement, number]> = [];
    let p = drag?.progress ?? 0;
    if (swap) {
      p = swap.from + (1 - swap.from) * ease(swap.age / swap.duration);
      if (!swap.match && !swap.regroup) p *= 1 - ease((swap.age - swap.duration) / .21);
    }
    const elapsed = swap?.match ? swap.age - swap.duration : -1;
    const pop = clamp(elapsed / POP_SECONDS);

    // 扣子和缎带复用绣片的实际中心、抬起幅度与倾角。落块阶段画的是交换后的盘，
    // 反查原主人后再取饰物，直到 land 一次性提交新坐标。
    const poses = new Map<number, Pose>();
    const fall = game.swap?.fall?.wave.match;
    const draw = (i: number) => {
      const kind = board[i];
      if (!isPatch(kind)) return;
      const target = i === a ? b : i === b ? a : -1;
      const cell = target < 0 ? i : target;
      const flying = target >= 0;
      const focus = i === selected || i === input.cursor;
      const ready = i === help?.a || (pointing && i === help?.b);
      const pressure = weight && game.sand.containsSand(i - SIDE) &&
        game.advice.choices.some(m => m.cleared.includes(i)) ? weight : 0;
      const tensed = preview?.includes(i) || (pop > 0 && swap!.match!.cleared.includes(i)) || pressure > .42;
      const hanging = !game.level.falling && pulled && last?.cells.includes(i + SIDE);
      const { dx, dy } = movement(game.swap, i, this.calm);
      let x = xOf(i) + dx, y = yOf(i) + (game.level.falling ? dy : .029), size = .935, tilt = 0;
      if (flying) {
        const lift = Math.sin(p * Math.PI);
        x += (xOf(target) - xOf(i)) * p;
        y += (yOf(target) - yOf(i)) * p;
        size += (i === a ? .098 : -.20) * lift;
        if (swap?.regroup && !this.calm) {
          x += (yOf(i) - yOf(target)) * lift * .26;
          y += (xOf(target) - xOf(i)) * lift * .26;
          tilt = (i === a ? 1 : -1) * lift * .24;
        }
      } else if (hanging && pulled) {
        y += .095 * Math.sin(since * 19) * Math.exp(-since * 4.8) * pulled;
      } else if (pressure) {
        y += .057 * pressure;
        size *= 1 - .039 * pressure;
      }
      if (game.playable) {
        if (preview?.includes(i)) marks.push([i, this.matchSeam, 1]);
        else if (focus || ready || i === input.target) {
          marks.push([i, this.pickSeam, .85 + .15 * pulse]);
          if (!flying) {
            const lift = i === help?.a ? .036 + .047 * pulse : .016 * pulse;
            size *= 1.01 + lift + (focus && game.level.width >= 7 ? .072 : 0);
            y -= lift * .68;
            if (i === help?.a && !this.calm) tilt = Math.sin(game.age * 7.3) * .042;
          }
        }
      }
      if (game.level.pocket && (game.pins.length || game.goals.bows.length)) {
        const owner = fall ? swappedCell(i, fall.a, fall.b) : i;
        if (game.pins.some(p => p.cell === owner) || game.goals.bows.some(t => t.cell === owner))
          poses.set(owner, { x, y, size, tilt, cell });
      }
      const group = swap?.match?.cleared;
      const extended = swap?.match?.fired || swap?.match?.sweeps;
      // 轻点两枚和快速划动没有按住预览的时间，松扣时仍须把整组三连交代清楚。
      const delay = group?.includes(cell) ? unravel(swap!.match!, group.indexOf(cell)) : 0;
      if (group?.includes(i)) {
        const index = group.indexOf(i);
        const age = extended ? elapsed - unravel(swap!.match!, index) : elapsed;
        // 拖动时可以看全范围，松手后随绣线抵达逐个点亮，分清原三连和连带消除。
        const reveal = extended && indirect(swap!.match!, index) ? ease((age + .045) / .075) : ease((p - .35) / .52);
        const mark = reveal * (1 - ease((age / POP_SECONDS - .34) / .56));
        if (mark > 0) marks.push([i, this.matchSeam, mark]);
      }
      if (pop > 0 && group?.includes(cell)) {
        const t = ease((elapsed - delay) / (extended ? .26 : POP_SECONDS - delay));
        size *= (1 + .17 * Math.sin(t * Math.PI * 1.4)) * (1 - ease((t - .35) / .65));
        tilt = .29 * t;
      }
      if (size > .003) drawPatch(ctx, this.images, kind, x, y, size, tilt);
      if (game.level.falling) return;
      const loop = tensed || hanging ? this.taut :
        (flying || focus || ready) ? this.raised : this.fixed;
      ctx.drawImage(loop, col(i), row(i) + 1, 1, .4);
    };
    for (let i = 0; i < COUNT; i++) if (i !== a && i !== b) draw(i);
    if (b >= 0) draw(b);
    if (a >= 0) draw(a);

    rigging(ctx, this.images, game, this.calm, input.active || selected >= 0, this.flush);
    if (game.goals.bows.length) ties(ctx, this.images, game, poses);
    if (!game.level.falling && last && since < .55 && !swap && !this.calm) this.showOpening(ctx, game, since);
    this.effects(ctx);
    // 所有砂、绣片、扣耳和飞絮画完再缝线，后一格的阴影也盖不到前一格。
    for (const [i, thread, opacity] of marks) {
      ctx.globalAlpha = opacity;
      ctx.drawImage(thread, col(i), row(i) + 1, 1, 1);
    }
    ctx.globalAlpha = 1;
    if (selected >= 0 && game.playable && !pointing) {
      for (const j of targets(game.advice.choices, selected)) {
        if (input.target < 0 || j === input.target) notch(ctx, selected, j, j === input.target);
      }
    }
    this.drawPins(ctx, game, poses, sample, selected);
    if (swap?.match?.sweeps) sew(ctx, this.images, swap.match, elapsed, this.calm);
    else if (sample?.sweeps) sew(ctx, this.images, sample, undefined, this.calm);
    if (swap?.regroup) gust(ctx, this.images, swap, this.calm);
    if (pointing) point(ctx, this.hand, help, game.guideAge, this.calm);
  }

  private showOpening(ctx: Paint, game: Journey, since: number) {
    ctx.save();
    ctx.globalAlpha = 1 - ease(since / .55);
    // 两侧线头缩回接缝，砂路正中不留隔线。
    const snap = ease(since / .24);
    ctx.lineCap = 'round';
    for (const i of game.last!.cells) {
      const x = xOf(i), y = yOf(i);
      for (const d of [-1, 1]) {
        if (adjacent(i, i + d) && game.board[i + d] === '.') continue;
        ctx.strokeStyle = '#fcd792';
        ctx.lineWidth = .038;
        ctx.beginPath();
        ctx.moveTo(x + d * .47, y - .21);
        ctx.quadraticCurveTo(x + d * (.12 + snap * .23), y - .3, x + d * (.04 + .37 * snap), y - .05);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  draw(ctx: Paint, game: Journey, input: Gesture, blend: number, resolution: number, trim: number, flush = false) {
    if (!this.texture || this.flush !== flush || this.state !== game.board || this.pixels !== resolution || this.lips !== game.sand.slots) {
      this.texture = sack(this.images, game.level, game.board, game.sand.slots, resolution, flush);
      this.flush = flush;
      this.lips = game.sand.slots;
      this.state = game.board;
      this.pixels = resolution;
    }
    const { width, height, left, top } = game.level;
    ctx.save();
    ctx.translate(-left, -top);
    const texture = this.texture;
    if (trim > 0) {
      const u = texture.height / (height + 2);
      // 只折短上沿下的空白底布，保留格子、背带和弧角尺寸。
      const head = .79, cut = head + trim;
      ctx.drawImage(texture, 0, 0, texture.width, head * u, left - .5, top - .5 + trim, width + 1, head);
      ctx.drawImage(texture, 0, cut * u, texture.width, texture.height - cut * u,
        left - .5, top - .5 + cut, width + 1, height + 2 - cut);
    } else ctx.drawImage(texture, left - .5, top - .5, width + 1, height + 2);
    if (game.last && !this.calm) {
      const at = Math.max(game.last.at, ...game.opened);
      unfold(ctx, game.sand.slots, game.age - at);
    }
    if (!game.level.falling) cuffs(ctx, game, this.calm);
    this.sand(ctx, game, blend, trim);
    if (game.level.pocket?.flow === 'out') {
      // 中缝只在露出的空槽里显现。星砂与底布都按照同一条界线分流。
      ctx.save();
      ctx.strokeStyle = '#9e8766';
      ctx.lineWidth = .053;
      ctx.beginPath();
      ctx.moveTo(SIDE >> 1, top + trim);
      ctx.lineTo(SIDE >> 1, SIDE + 1);
      ctx.stroke();
      ctx.setLineDash([.093, .076]);
      ctx.lineWidth = .029;
      ctx.strokeStyle = '#fff4cf';
      ctx.stroke();
      ctx.restore();
    }
    folds(ctx, this.images, game);
    this.tiles(ctx, game, input);
    this.motifs.draw(ctx, game, trim);
    ctx.restore();
  }
}
