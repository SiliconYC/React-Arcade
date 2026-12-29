import { SIDE, adjacent, type Move } from '../game/board';
import type { Journey } from '../game/flight';
import { ease } from './sprites';
import { type Layout, slotAt } from './layout';

const ENTER = 1 / 3, EXIT = 1 / 6, DOMINANCE = 1.5, SNAP = .115;
const arrows: Record<string, number> = { ArrowUp: -SIDE, ArrowDown: SIDE, ArrowLeft: -1, ArrowRight: 1 };

interface Contact {
  id: number;
  i: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  tap: boolean;
  target?: number;
  crossed?: boolean;
}
export interface Drag { a: number; b: number; progress: number }

// 快速反向时可能两次采样恰好跨过原点。只在连线确实穿过中心区时回中，绕到另一条轴不换档。
function crossesCenter(f: Contact, dx: number, dy: number) {
  const x = dx - f.dx, y = dy - f.dy;
  if (!x && !y) return false;
  const t = -(f.dx * x + f.dy * y) / (x * x + y * y);
  return t > 0 && t < 1 && Math.hypot(f.dx + t * x, f.dy + t * y) < EXIT;
}

export class Gesture {
  private finger?: Contact;
  private motion?: { a: number; b: number; start: number; from: number; to: 0 | 1 };
  preview?: Move;
  selected = -1;
  cursor = -1;
  constructor(readonly game: Journey, private pick: () => void) {}

  // 档位属于输入，动画只管两格间的过渡。松手时不靠动画进度判断是否提交。
  get moving(): Drag | undefined {
    const tween = this.motion;
    if (tween) {
      const { a, b, start, from, to } = tween;
      const t = (this.game.age - start) / SNAP;
      if (to || t < 1) return { a, b, progress: from + (to - from) * ease(t) };
    }
    if (this.finger) return { a: this.finger.i, b: -1, progress: 0 };
  }
  get ready() { return this.game.playable; }
  get active() { return this.finger !== undefined; }
  get origin() { return this.finger?.i ?? this.selected; }
  get target() { return this.finger?.target ?? -1; }

  down(id: number, x: number, y: number, layout: Layout) {
    if (!this.ready || this.finger) return false;
    this.game.interrupt();
    this.cursor = -1;
    const i = slotAt(layout, x, y);
    if (!this.game.pickable(i)) {
      this.selected = -1;
      return false;
    }
    this.finger = { id, i, x, y, dx: 0, dy: 0, tap: true };
    this.motion = undefined;
    this.pick();
    return true;
  }

  private release() {
    const now = this.moving;
    if (this.motion?.to && now) {
      this.motion = { a: now.a, b: now.b, start: this.game.age, from: now.progress, to: 0 };
    }
    this.preview = undefined;
  }

  move(id: number, x: number, y: number, layout: Layout) {
    const f = this.finger;
    if (!f || id !== f.id) return;
    const dx = (x - f.x) / layout.unit, dy = (y - f.y) / layout.unit;
    const ax = Math.abs(dx), ay = Math.abs(dy), distance = Math.max(ax, ay);
    if (distance >= Math.min(EXIT, Math.max(.1, 6 / layout.unit))) f.tap = false;
    const crossed = f.target !== undefined && crossesCenter(f, dx, dy);
    f.dx = dx;
    f.dy = dy;
    if (distance <= EXIT || crossed) {
      if (f.target !== undefined) this.release();
      f.target = undefined;
      f.crossed = distance > EXIT;
      return;
    }
    if (f.target !== undefined || f.crossed || distance < ENTER || distance < DOMINANCE * Math.min(ax, ay)) return;
    const b = f.i + (ax > ay ? Math.sign(dx) : Math.sign(dy) * SIDE);
    if (!adjacent(f.i, b) || !this.game.pickable(b)) return;
    const now = this.moving;
    f.target = b;
    this.preview = this.game.preview(f.i, b) ?? undefined;
    this.motion = { a: f.i, b, start: this.game.age, from: now?.b === b ? now.progress : 0, to: 1 };
  }

  up(id: number, x: number, y: number, layout: Layout) {
    const f = this.finger;
    if (!f || id !== f.id) return;
    this.game.interrupt();
    this.move(id, x, y, layout);
    const progress = this.moving?.progress ?? 0;
    this.finger = this.preview = undefined;
    if (!this.ready) { this.cancel(); return; }
    if (f.tap) this.tap(f.i);
    else {
      this.selected = -1;
      if (f.target !== undefined) {
        this.motion = undefined;
        this.game.trySwap(f.i, f.target, progress);
      }
    }
  }

  private tap(i: number) {
    if (!this.game.pickable(i)) return;
    if (adjacent(this.selected, i)) {
      this.game.trySwap(this.selected, i);
      this.selected = -1;
    } else this.selected = this.selected === i ? -1 : i;
  }

  cancel(id?: number) {
    if (id !== undefined && id !== this.finger?.id) return;
    this.release();
    this.finger = undefined;
    this.selected = this.cursor = -1;
  }

  key(key: string) {
    if (!this.ready || this.finger) return false;
    const d = arrows[key];
    if (!d && key !== 'Enter' && key !== ' ') return false;
    // 进入棋盘时只跟随已经展示的手势，普通观察不把键盘焦点送到最短路线。
    if (!this.game.pickable(this.cursor)) {
      const tutorial = this.game.firstLook || this.game.level.hints !== 'request';
      const guide = tutorial ? this.game.advice.next : this.game.help;
      this.cursor = guide?.a ?? this.game.board.search(/[HFLPMC]/);
    }
    this.game.interrupt();
    if (!d) {
      this.pick();
      this.tap(this.cursor);
    } else {
      let c = this.cursor + d;
      while (adjacent(c, c - d)) {
        if (this.game.pickable(c)) {
          this.cursor = c;
          break;
        }
        c += d;
      }
    }
    return true;
  }
}
