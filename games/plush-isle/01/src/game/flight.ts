import { adjacent, isPatch, row, col, SIDE, swappedCell, type Board, type Move } from './board';
import { exchange, type Pin } from './items';
import { fallExchange, settle, type Turn, type Wave } from './fall';
import { clearTo, firstGoals, playPocket, unlocked, type Goals, type PocketTurn } from './pocket';
import { advise, follow, guide, type Advice } from './hint';
import type { Flight } from './levels';
import { Sand, HZ, GRAIN, HEIGHT, type Grain } from './sand';
import { OPEN_TICK } from './hardware';

export const POP_SECONDS = .30;
export const SWEEP_DELAY = .12;
export const SWEEP_TIME = .32;
// 同一轮内的多条绣线依次起飞、并行收尾。大盘交叉组合不能排队数秒。
export const sweepAt = (m: Move, k: number) => k * Math.min(.12, .24 / Math.max(1, (m.sweeps?.length ?? 1) - 1));
export const PIN_REACH = .2;
export const fallTime = (rows: number) => .106 + .132 * Math.sqrt(rows);
export function dropBy(rows: number, age: number) {
  const t = Math.min(1, age / fallTime(rows));
  return rows * t * (.23 + .77 * t);
}

/** 逐列取最上面那片布的实时高度，物理与画面共用下落曲线。 */
function movingSurface(wave: Wave, age: number) {
  const surface = Array<number>(SIDE).fill(HEIGHT - 1);
  for (let i = 0; i < wave.distance.length; i++) {
    if (!isPatch(wave.match.after[i])) continue;
    const top = row(i) + 1 + dropBy(wave.distance[i], age);
    surface[col(i)] = Math.min(surface[col(i)], Math.floor(top * GRAIN));
  }
  return surface;
}
export const unhookDelay = (index: number, count: number) => .105 * index / Math.max(1, count - 1);

export type Cue = 'pick' | 'swap' | 'return' | 'pop' | 'unhook' | 'pour' | 'rewind' | 'hint' | 'flying' |
  'wheel' | 'secondWheel' | 'open' | 'fold' | 'charm' | 'chain' | 'dock';

export interface Arrival {
  turns: number;
  shortest: number;
  relay: boolean;
  bonus?: number;
  charms?: string[];
}

/** cleared 依次记录原组合、形状命中、绣扣命中。每个绣扣等自己的绣片被击中才放线。
 * 同时命中的绣扣可以并行。每轮只算一次，声音、亮边、出线和掉落沿用同一组时间。 */
const timings = new WeakMap<Move, { direct: number; hits: number[]; pins: number[]; duration: number }>();
function timing(m: Move) {
  const prior = timings.get(m);
  if (prior) return prior;
  const { cleared, sweeps = [], fired = [] } = m;
  const direct = cleared.length - sweeps.reduce((n, s) => n + s.extra.length, 0)
    - fired.reduce((n, f) => n + f.extra.length, 0);
  const hits = Array.from({ length: direct }, (_, i) => unhookDelay(i, direct));
  let last = 0;
  sweeps.forEach((s, k) => {
    last = SWEEP_DELAY + sweepAt(m, k) + SWEEP_TIME;
    for (let i = 0; i < s.extra.length; i++) hits.push(last);
  });
  const pins = fired.map(f => {
    const start = hits[cleared.indexOf(f.cell)];
    f.extra.forEach((_, i) => hits.push(start + PIN_REACH + unhookDelay(i, f.extra.length)));
    return start;
  });
  const result = { direct, hits, pins, duration: POP_SECONDS + Math.max(last, ...hits) };
  timings.set(m, result);
  return result;
}
export const pinAt = (m: Move, index: number) => timing(m).pins[index];
export const indirect = (m: Move, index: number) => index >= timing(m).direct;
export const unravel = (m: Move, index: number) => m.fired || m.sweeps ?
  timing(m).hits[index] : unhookDelay(index, m.cleared.length);
export const popDuration = (m: Move) => m.fired || m.sweeps ? timing(m).duration : POP_SECONDS;

interface Effects {
  cue?: (name: Cue) => void;
  spill?: (g: Grain) => void;
  burst?: (i: number, kind: string) => void;
}
interface Opening { cells: number[]; at: number; dry?: boolean; charms?: string[] }
interface Snapshot {
  board: Board;
  cursor: number;
  goals: Goals;
  pins: readonly Pin[];
  sand: Sand;
  last?: Opening;
  tail: number;
  opened: number[];
}
export interface Exchange {
  a: number;
  b: number;
  from: number;
  duration: number;
  age: number;
  match: Move | null;
  fall?: { wave: Wave; age: number };
  regroup?: boolean;
}

export class Journey {
  board: Board;
  pins: readonly Pin[];
  goals: Goals;
  private cursor = 0;
  private turn?: Turn | PocketTurn;
  private wave = 0;
  sand: Sand;
  advice: Advice;
  private readonly past: Snapshot[] = [];
  private before?: Snapshot;
  private requested = false;
  private example?: Move;
  private missed = 0;
  private tail = 0;
  private prepared = false;
  leaving = false;
  opened: number[];
  readonly shortest: number;
  last?: Opening;
  swap: Exchange | null = null;
  outcome: 'flying' | null = null;
  /** 演出和空闲引导的时钟。两者都不参与胜负。 */
  age = 0;
  idle = 0;
  finishAge = 0;

  dockAge = 0;

  constructor(readonly level: Flight, private fx: Effects = {}, readonly bonus = 0) {
    this.board = level.board;
    this.pins = level.pins;
    this.goals = firstGoals(level);
    this.sand = new Sand(level);
    this.advice = this.look();
    this.shortest = this.advice.length;
    this.opened = level.winches.map(() => -Infinity);
  }

  private look() {
    return this.level.pocket ? guide(this.level, this.board, this.pins, this.goals, this.cursor)
      : advise(this.level, this.board, this.last?.cells, this.pins);
  }

  get turns() { return this.past.length; }
  get started() { return this.turns > 0 || !!this.before; }
  get shuffling() { return !!this.swap?.regroup; }
  get stranded() {
    return !!this.level.falling && !this.headwind && !this.swap && !this.leaving && !this.outcome &&
      this.remaining > 0 && !this.advice.choices.length;
  }
  // 通路已开到第一粒砂出袋之间仍然要算物理，不能插入下一手或撤回打断。
  get remaining() {
    return this.level.wind === undefined ? Infinity : this.level.wind + this.bonus - this.turns;
  }
  /** 末羽打通出口时，照常等第一粒砂穿底，不能抢先判停。 */
  get headwind() {
    // 走错路也不把一张注定失败的盘交还玩家。图里包含了免费重排与所有连消，
    // 只有全部分支都超过本段预算才提前靠岸，末手通路仍要等真实的砂出袋。
    return !!this.level.pocket && !this.swap && !this.outcome && !this.leaving &&
      this.remaining > 0 && this.advice.length > this.remaining;
  }
  get exhausted() { return this.headwind || this.stranded || (this.remaining <= 0 && !this.leaving && !this.outcome); }
  get docked() { return this.exhausted && (!!this.level.pocket || this.sand.settled); }
  get playable() { return !this.swap && !this.outcome && !this.leaving && !this.exhausted; }
  get relay() { return this.prepared && this.sand.wheels.every(t => t >= OPEN_TICK); }
  get arrival(): Arrival {
    const run = { turns: this.turns, shortest: this.shortest, relay: this.relay };
    if (this.level.wind === undefined) return run;
    const opened = [...this.past.map(s => s.last), this.last];
    return { ...run, bonus: this.bonus, charms: [...new Set(opened.flatMap(step => step?.charms ?? []))] };
  }
  get canUndo() { return this.playable && this.turns > 0; }
  get canSuggest() { return this.playable && !!this.advice.next; }
  get firstLook() { return this.level.demonstrate && !this.started; }

  pickable(i: number) { return isPatch(this.board[i]); }

  preview(a: number, b: number) {
    return this.level.falling ? fallExchange(this.pins, this.board, a, b, !!this.level.pocket) : exchange(this.level, this.board, a, b);
  }

  cost(m: Move) {
    if (this.level.pocket) {
      const next = follow(this.level, this.cursor, m);
      return next === -1 ? 1 : 1 + (this.level.chart?.[next]?.[0] ?? Infinity);
    }
    const end = this.level.falling ? settle(this.level, this.pins, m) : undefined;
    return 1 + advise(this.level, end?.board ?? m.after, undefined, end?.pins).length;
  }

  /** 只有显式点试盘的「看一手」才会提交演示，普通提示永不代玩。触摸可随时接管。 */
  demonstrate(a: number, b: number) {
    if (!this.playable || this.turns) return;
    this.interrupt();
    this.example = this.preview(a, b) ?? undefined;
  }

  interrupt() {
    this.example = undefined;
    this.idle = 0;
    this.requested = false;
  }

  /** 先提起一枚，稍后再示范换位。建议可被任意操作打断，永远不代点。 */
  get nudge() {
    return this.level.hints === 'request' && this.canSuggest && !this.firstLook &&
      !this.requested && this.idle >= (this.missed >= 2 ? 2.4 : 10);
  }
  /** 仅在求助时告诉玩家还差几羽，避免每一步都用计数器泄露正解。 */
  get shortfall() {
    return this.manualHint ? Math.max(0, this.advice.length - this.remaining) : 0;
  }
  get help() {
    if (this.example) return this.example;
    if (!this.canSuggest || this.advice.length > this.remaining) return;
    // 观察和误划都不替玩家选路。首次示范只覆盖新机关的第一手。
    if (!this.firstLook && !this.requested && (this.level.hints === 'request' ||
      (this.level.wind && this.missed < 2 && this.idle < 10))) return;
    const lift = this.firstLook ? .48 : this.level.route && this.missed < 2 ? 5.6 : 3;
    if (this.requested || this.idle >= lift) return this.advice.next;
  }
  get guideAge() {
    if (this.requested || this.example) return this.idle;
    if (!this.level.route) return this.idle - (this.firstLook ? 1.06 : 5);
    // 主动求助立即演示。教学手势之间留一段自己读盘的时间。
    const t = this.idle - (this.firstLook ? 1.06 : this.missed >= 2 ? 3.6 : this.level.wind ? 11.3 : 7);
    return this.missed < 2 && t >= 2.32 && t < 12 ? -1 : t;
  }
  get manualHint() { return this.requested && this.canSuggest; }

  suggest() {
    if (!this.canSuggest) return;
    this.example = undefined;
    this.requested = true;
    this.idle = 0;
    this.fx.cue?.('hint');
  }

  trySwap(a: number, b: number, from = 0) {
    if (!this.playable || !adjacent(a, b) || !this.pickable(a) || !this.pickable(b)) return false;
    this.interrupt();
    const match = this.preview(a, b);
    if (match) {
      this.before = {
        board: this.board, pins: this.pins, cursor: this.cursor, goals: this.goals, sand: this.sand.copy(), last: this.last,
        tail: this.tail, opened: this.opened.slice(),
      };
      if (this.level.falling) {
        this.wave = 0;
        this.turn = this.level.pocket ? playPocket(this.level, this, match, this.cost(match) <= this.remaining)
          : settle(this.level, this.pins, match, this.remaining > 1);
      }
    } else this.missed++;
    const advance = Math.min(1, Math.max(0, from));
    this.swap = { a, b, match, from: advance, age: 0, duration: .065 + .125 * (1 - advance) };
    this.fx.cue?.(match ? 'swap' : 'return');
    return !!match;
  }

  undo() {
    if (!this.canUndo) return;
    this.interrupt();
    const prev = this.past.pop()!;
    this.board = prev.board;
    this.pins = prev.pins;
    this.goals = prev.goals;
    this.cursor = prev.cursor;
    this.sand = prev.sand;
    this.tail = prev.tail;
    this.opened = prev.opened;
    this.missed = 0;
    this.last = prev.last;
    this.advice = this.look();
    this.fx.cue?.('rewind');
  }

  private animateSwap() {
    const play = this.swap!;
    const { match, duration, a, b, fall } = play;
    if (fall) {
      fall.age += 1 / HZ;
      // 横移时只在压实后打开外露的槽，避免一粒砂穿到正在滑过的绣片下面。
      if (!this.level.pocket || this.level.pocket.flow === 'down')
        this.sand.setBoard(fall.wave.board, movingSurface(fall.wave, fall.age));
      if (fall.age >= fallTime(fall.wave.farthest) + .076) this.land(fall.wave);
      return;
    }
    if (play.regroup) {
      play.age += 1 / HZ;
      if (play.age >= duration) this.commit(this.turn!.waves[0].match);
      return;
    }
    const prior = play.age;
    play.age += 1 / HZ;
    if (!match) {
      if (play.age > duration + .22) this.swap = null;
      return;
    }
    for (const [index, i] of match.cleared.entries()) {
      const instant = duration + unravel(match, index);
      if (prior >= instant || play.age < instant) continue;
      const k = match.fired?.findIndex(f => f.extra[0] === i) ?? -1;
      const special = match.sweeps?.some(s => s.extra[0] === i);
      this.fx.cue?.(special ? 'charm' : k >= 0 ? (k === 0 ? 'charm' : 'chain') :
        index === 0 ? (this.wave ? 'chain' : 'pop') : 'unhook');
      this.fx.burst?.(i, this.board[swappedCell(i, a, b)]);
    }
    if (play.age < duration + popDuration(match) || (this.level.route && !this.level.pocket && !this.wave && !this.sand.settled)) return;
    if (!this.turn) return this.commit(match);
    const wave = this.turn.waves[this.wave];
    if (wave.farthest) {
      if (!this.wave) this.fx.cue?.('pour');
      play.fall = { wave, age: 0 };
    } else this.land(wave);
  }

  private land(wave: Wave) {
    this.board = wave.board;
    this.pins = wave.pins;
    const turn = this.turn!;
    if ('goalsByWave' in turn) this.goals = turn.goalsByWave[this.wave];
    const next = turn.waves[++this.wave];
    // 每轮压实后新增的空槽不会再被填回，砂可以边连消边滚动。先封住下沿，到整手结束才出袋。
    if (this.level.pocket && (next || turn.shuffle)) this.sand.setBoard(this.board, undefined, false);
    if (next) {
      this.swap = { a: -1, b: -1, from: 1, age: 0, duration: .115, match: next.match };
    } else if (turn.shuffle) {
      const { a, b } = turn.shuffle;
      this.fx.cue?.('rewind');
      this.swap = { a, b, from: 0, age: 0, duration: .58, match: null, regroup: true };
    } else this.commit(turn.waves[0].match);
  }

  /** 整手只扣一羽。连消中间露出的格子可能马上被填回，不能让砂穿过临时空位。 */
  private commit(match: Move) {
    const before = this.before!, turn = this.turn;
    this.past.push(before);
    this.before = this.turn = undefined;
    this.wave = 0;
    this.board = turn?.board ?? match.after;
    if (turn && 'goalsByWave' in turn) {
      this.pins = turn.pins;
      this.goals = turn.goals;
    }
    const cells = turn ? [...before.board].map((_, i) => i).filter(i => isPatch(before.board[i]) && this.board[i] === '.') : match.cleared;
    this.last = { cells, at: this.age };
    const fired = turn ? turn.waves.flatMap(w => w.match.fired ?? []) : match.fired;
    if (fired?.length) this.last.charms = fired.filter(f => f.extra.length).map(f => f.item);
    if (this.level.pocket) this.cursor = follow(this.level, this.cursor, match);
    this.sand.setBoard(this.board, undefined, unlocked(this.goals));
    this.swap = null;
    this.advice = this.look();
    this.missed = 0;
    if (this.level.pocket) {
      // 大盘的空槽只会增加，直落的重星保证通路有砂可过。余砂继续滚动，
      // 无需在输入线程预跑整袋粒子。这里只锁住已通的盘，胜负仍由 spill 结算。
      this.leaving = this.advice.connected;
      this.prepared = this.leaving && this.level.winches.length === 2 &&
        this.level.winches.every(w => !clearTo(this.level, before.board, w.scoop));
    } else if (this.level.route) {
      const next = this.sand.preview(cells);
      this.tail = next.ticks;
      this.last.dry = !next.wet;
      this.leaving = next.leaving;
      this.prepared = this.leaving && this.level.winches.length === 2 && this.sand.wheels.every(t => !t);
    } else this.leaving = this.advice.connected;
    if (!this.leaving && !turn?.waves[0].farthest) this.fx.cue?.(this.last.dry ? 'fold' : 'pour');
    this.idle = 0;
  }

  private spill = (grain: Grain) => {
    // 只能由物理越界触发。演出期间还有砂粒落下，不重复发出救援事件。
    if (!this.outcome) {
      this.outcome = 'flying';
      this.fx.cue?.('flying');
    }
    this.fx.spill?.(grain);
  };

  private advance() {
    if (this.sand.settled) return;
    this.tail = Math.max(0, this.tail - 1);
    this.sand.step(this.spill);
    const { wheels } = this.sand;
    for (let k = 0; k < wheels.length; k++) {
      if (wheels[k] === 1) this.fx.cue?.(k ? 'secondWheel' : 'wheel');
      if (wheels[k] === OPEN_TICK && this.opened[k] === -Infinity) {
        this.opened[k] = this.age;
        this.fx.cue?.('open');
      }
    }
  }

  private get winding() {
    return this.sand.wheels.some(t => t > 0 && t < OPEN_TICK);
  }

  step() {
    this.age += 1 / HZ;
    if (this.outcome) this.finishAge += 1 / HZ;
    else if (this.swap) {
      // 新手势立即响应。用两枚绣片交换的时间收完上一股砂，所有手速都从
      // 同一个已经停稳的粒子状态开下一处口子。空挥和等待不改变结算次序。
      if (this.level.route && this.swap.match && this.tail) {
        const frames = Math.max(1, Math.ceil((this.swap.duration + popDuration(this.swap.match) - this.swap.age) * HZ));
        const n = Math.ceil(this.tail / frames);
        // 连划可以收快散砂，但不能把一整段转轴、收线和解扣挤在一帧里。
        for (let k = 1; k < n && !this.winding; k++) this.advance();
      }
      this.animateSwap();
    }
    else {
      this.idle += 1 / HZ;
      if (this.example && this.idle >= 1.16) this.trySwap(this.example.a, this.example.b);
    }
    if (this.started) {
      this.advance();
      if (this.level.pocket && this.leaving && !this.outcome && !this.winding && this.idle > .62) this.advance();
    }
    if (this.docked) {
      if (!this.dockAge) this.fx.cue?.('dock');
      this.dockAge += 1 / HZ;
    }
  }
}
