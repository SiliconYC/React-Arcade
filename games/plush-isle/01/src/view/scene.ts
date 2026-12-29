import { Journey } from '../game/flight';
import type { Encounter } from '../game/lessons';
import { GRAIN, HZ } from '../game/sand';
import { trips, type Flight } from '../game/levels';
import { sound } from '../audio';
import { Gesture } from './gesture';
import { type Layout, measure } from './layout';
import { clamp, drawPatch, ease, glint, type Paint, type Sprites } from './sprites';
import { BoardPainter } from './board';
import { cargo, ribbons, welcome } from './homecoming';

const STEP = 1 / HZ;

export class Scene {
  readonly game: Journey;
  readonly input: Gesture;
  private readonly board: BoardPainter;
  private readonly ctx: Paint;
  private scale = 1;
  private debt = 0;
  private rewind = 0;
  private awake = 0;
  private exitX?: number;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  layout: Layout;

  constructor(readonly canvas: HTMLCanvasElement, readonly images: Sprites, level: Flight, readonly index: number, bonus = 0, private trial = false) {
    this.ctx = canvas.getContext('2d')!;
    this.layout = measure(1, 1, false, level);
    this.board = new BoardPainter(images, this.calm);
    this.game = new Journey(level, {
      spill: grain => {
        this.exitX ??= (grain.x + .5) / GRAIN - level.left;
        this.board.spill(grain);
      },
      burst: (cell, kind) => this.board.burst(cell, kind, this.game),
      cue: sound.play,
    }, bonus);
    this.input = new Gesture(this.game, () => sound.play('pick'));
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.scale = Math.min(2.4, Math.max(2, window.devicePixelRatio || 1), 2250 / Math.max(height, width, 1));
    const stageHeight = this.canvas.parentElement!.clientHeight;
    this.layout = measure(width, stageHeight, this.canvas.clientHeight === stageHeight, this.game.level, this.trial);
    this.canvas.width = Math.round(width * this.scale);
    this.canvas.height = Math.round(height * this.scale);
    this.input.cancel();
    this.draw();
  }

  undo() {
    if (!this.game.canUndo) return;
    this.input.cancel();
    this.game.undo();
    this.rewind = this.calm ? 0 : 1;
    this.board.clear();
  }

  step(dt: number, discover?: (event: Encounter) => boolean) {
    const game = this.game;
    this.debt += Math.min(.25, Math.max(0, dt));
    while (this.debt >= STEP) {
      // 到位与起爆之间停住，连消同样逐轮检查。关闭教程后才发第一声、拆第一片。
      const s = game.swap;
      if (discover && s?.match && s.age < s.duration && s.age + STEP >= s.duration &&
        discover({ kind: 'contact', board: game.board, move: s.match })) {
        this.debt = 0;
        break;
      }
      this.debt -= STEP;
      game.step();
      if (this.input.active) game.interrupt();
      // 点到一枚无法成线的孤片时，不让这个选中态一直遮住空闲引导。
      const sel = this.input.selected;
      if (!this.input.active && sel >= 0 && game.idle >= 3 && game.help &&
        !game.advice.choices.some(m => m.a === sel || m.b === sel)) this.input.cancel();
      if (game.outcome && (this.input.active || sel >= 0)) this.input.cancel();
      this.board.step(STEP);
      this.rewind = Math.max(0, this.rewind - STEP * 2.65);
      this.awake += ((game.started ? 1 : 0) - this.awake) * .084;
    }
    this.draw();
  }

  private pilot(ctx: Paint, head: number, joy: number) {
    const { short, x, unit, level } = this.layout;
    const side = x / unit - .3;
    const { cast } = trips[this.index];
    if (short) {
      const id = cast.mini ?? 0;
      const mini = this.images.crew[cast.fleet ?? 'minis'];
      const half = mini.width / 2;
      const { pockets, height } = this.layout;
      const room = pockets?.leftRoom ?? Infinity;
      const size = Math.min(side * 1.14, height / unit * .46, room / unit);
      const px = -.31 - side * .5;
      const py = (pockets ? pockets.left + room / 2 : .388 * height) / unit - head + (this.calm ? 0 : .065 * Math.sin(this.game.age * 2.2));
      ctx.drawImage(mini, id % 2 * half, Math.floor(id / 2) * half, half, half,
        px - .5 * size, py - size * .5, size, size);
      return;
    }
    const overseas = cast.companion !== undefined;
    // 顶边缝有收集牌时，优先保住乘客的眼睛和表情。矮屏只裁上方球囊。
    const badge = level.pocket?.bows?.length || level.pocket?.collect;
    const h = Math.max(head - .063, badge ? 2.02 : 0);
    const w = h * (overseas ? 2.08 : 1024 / 459);
    const mid = level.width / 2;
    const bob = this.calm ? 0 : Math.sin(this.game.age * 2.2) * .021;
    ctx.save();
    ctx.translate(mid - .03 * w, -.093 - .10 * h + bob);
    if (!this.calm) ctx.rotate(.006 * Math.sin(this.game.age * 1.65));
    const portrait = (id: string) => {
      const source = this.images.crew[id];
      const row = overseas ? 11 + cast.slot * source.height / 4 : 23 + cast.slot * 511;
      const segment = overseas ? source.height / 4 - 27 : 459;
      ctx.drawImage(source, 0, row, source.width, segment, -w / 2, -h * .9, w, h);
    };
    if (joy < 1) portrait(cast.portrait);
    if (joy > 0) {
      ctx.globalAlpha = joy;
      portrait(cast.happy);
    }
    ctx.restore();
  }

  // 第一趟掉下来的小叶子会出现在随后的缝毯分镜里，跟随本次实际出口。
  private keepsake(ctx: Paint) {
    if (this.exitX === undefined || !trips[this.index].spec.keepsake || this.layout.short || this.calm) return;
    const a = this.game.finishAge;
    if (a < .19) return;
    const { width, height } = this.game.level;
    const fall = clamp((a - .19) / .47);
    const drift = ease((a - .48) / .9);
    const x = this.exitX + (width + .58 - this.exitX) * drift;
    const y = height + 1 + 1.33 * fall * fall + .36 * Math.sin(drift * Math.PI);
    ctx.save();
    ctx.globalAlpha = ease((a - .19) / .12) * (1 - ease((a - 1) / .41));
    drawPatch(ctx, this.images, 'L', x, y, .43, 1.63 * fall + 4.3 * drift);
    ctx.restore();
  }

  // 紫云随消除醒来，等待时只呼吸。无论想多久都不会因为停顿追上吊篮。
  private cloud(ctx: Paint, foot: number, win: number) {
    const { short, unit, width, x, level } = this.layout;
    const t = this.game.age;
    const side = (width - x) / unit - level.width;
    const { pockets, y } = this.layout;
    const room = pockets?.rightRoom ?? Infinity;
    const w = short ? Math.min(4, side * 1.11, room / unit * 1.95) : Math.min(level.width + .35, .45 + foot * 1.76);
    const pulse = this.calm ? 0 : Math.sin(t * 1.87) * .055;
    const cx = short ? level.width + .52 * side : level.width * .581 + pulse;
    const cy = (pockets ? (pockets.right + room * .56 - y) / unit : short ? (level.height + 1) * .478 : level.height + 1 + foot * .585 + .133)
      + pulse - (.136 * this.awake) + (this.calm ? 0 : win * (short ? .65 : 1.12));
    const draw = (which: number, alpha: number) => {
      if (alpha <= 0) return;
      ctx.globalAlpha = alpha;
      ctx.drawImage(this.images.faces[which], cx - w / 2, cy - w * .238, w, w * .476);
    };
    ctx.save();
    draw(0, 1 - this.awake);
    draw(1, this.awake);
    ctx.restore();
  }

  /** 开场吊篮下沉时，按下的位置也要跟着布袋移动。 */
  get offsetY() {
    if (this.calm) return 0;
    return -.19 * (1 - ease(this.game.age / .51)) - 1.44 * ease((this.game.finishAge - .24) / 1.52);
  }

  private draw() {
    const { ctx, layout: { width, height, unit, x, y, level, trim }, game } = this;
    const head = y / unit, foot = (height - y) / unit - level.height - 1;
    const win = ease((game.finishAge - .24) / 1.52);
    const joy = ease((game.finishAge - .075) / .33);
    const device = unit * this.scale;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, width + 1, this.canvas.height / this.scale + 1);
    ctx.setTransform(device, 0, 0, device, x * this.scale, y * this.scale);
    const { cast, spec } = trips[this.index];
    const pillow = cast.nest === undefined ? undefined : welcome(ctx, this.images, this.layout,
      cast.nest, spec.nest ?? 0, foot, this.calm ? 0 : game.age, this.calm ? 0 : win);
    if (cast.companion !== undefined) cargo(ctx, this.images, this.layout,
      cast.companion, foot, this.calm ? 0 : game.age, this.calm ? 0 : win);
    else if (!pillow) this.cloud(ctx, foot, win);
    ctx.save();
    ctx.translate(0, this.offsetY);
    this.pilot(ctx, head, joy);
    this.board.draw(ctx, game, this.input, this.debt / STEP, device, trim, this.layout.flush);
    this.keepsake(ctx);
    if (this.rewind) {
      ctx.fillStyle = 'rgba(255,237,178,' + .32 * this.rewind + ')';
      ctx.beginPath();
      ctx.roundRect(0, 0, level.width, level.height + 1, .3);
      ctx.fill();
    }
    ctx.restore();
    if (pillow && game.outcome && game.relay) ribbons(ctx, game, pillow, this.offsetY, this.calm);
    if (win > 0 && win < 1 && !this.calm) {
      for (let i = 0; i < 36; i++) {
        const a = i * 2.414, r = .46 + win * (i % 7 + 1);
        glint(ctx, level.width * .5 + r * Math.cos(a), level.height * .6 + r * Math.sin(a) - win,
          .103 * Math.sin(win * Math.PI));
      }
    }
  }
}
