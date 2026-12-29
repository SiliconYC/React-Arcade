import { SIDE, col, type Board } from './board';
import { clearTo, firstGoals, unlocked } from './pocket';
import type { Flight } from './levels';
import { below, CUP, cupCenter, cupEdge, GRAIN, leftOf, OPEN_TICK, rails } from './hardware';

// 每格横排八颗。格点只约束碰撞，绘制时相邻物理步之间连续插值。
export { GRAIN };
export const WIDTH = SIDE * GRAIN;
export const HEIGHT = (SIDE + 1) * GRAIN;
export const HZ = 60;
const FLOOR = WIDTH * HEIGHT;
const WALL = -1;

export interface Grain {
  x: number;
  y: number;
  px: number;
  py: number;
  speed: number;
  carry: number;
  dx: number;
  dy: number;
  kind: number;
  star: boolean;
  plumb?: boolean;
  escaped: boolean;
}

export interface Mouth {
  left: number;
  right: number;
  open: boolean;
}

/** 只有相邻的两片布都解开时，共用的折边才会摊平。坐标以砂粒为单位。 */
export function openings(level: Flight, board: Board, wheels: readonly number[] = [], release = true) {
  const slots: Mouth[] = [];
  for (const column of level.mouths) {
    const cell = SIDE * (SIDE - 1) + column;
    const open = release && board[cell] === '.' && (level.pocket
      ? clearTo(level, board, cell) && level.winches.every((_, k) => (wheels[k] ?? 0) >= OPEN_TICK)
      : !level.winches.some((w, k) => w.gate === cell && (wheels[k] ?? 0) < OPEN_TICK));
    const prev = slots.at(-1);
    const right = (column + 1) * GRAIN - level.hem;
    if (prev && prev.open && open && prev.right + level.hem === column * GRAIN) {
      prev.right = right;
    } else {
      slots.push({ left: column * GRAIN + level.hem, right, open });
    }
  }
  return slots;
}

export class Sand {
  readonly grains: Grain[] = [];
  private readonly grid = new Int16Array(FLOOR + WIDTH);
  private readonly exits = new Float32Array(WIDTH);
  private seed = 17889;
  private release = true;
  private board: Board;
  private surface?: readonly number[];
  readonly wheels: number[];
  slots: Mouth[] = [];
  escaped = 0;
  atRest = 0;

  constructor(readonly level: Flight, populate = true) {
    this.board = level.board;
    this.wheels = level.winches.map(() => 0);
    if (!populate) return;
    this.release = unlocked(firstGoals(level));
    this.setBoard(level.board);
    // 重星只沿着标记的出口直落。边轮小斗上另放一粒直落的种砂，保证有路就能接到。
    const streams = new Set(level.mouths.map(x => x * GRAIN + GRAIN / 2));
    const scoops = new Set(level.winches.map(w => cupEdge(level, w.scoop) + (col(w.scoop) === level.left ? 1 : 0)));
    // 一层可见的储砂加上盘内预装的砂。上方留白不藏额外的砂源。
    const start = level.top * GRAIN;
    for (let y = start; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const i = y * WIDTH + x;
        const dx = x - level.left * GRAIN, dy = y - start;
        if (this.grid[i] || (level.route?.weir && dy >= GRAIN)) continue;
        // 侧向压实时会预留内槽。与储砂层隔断的空格开局必须是空的。
        if (level.pocket && dy >= GRAIN && !clearTo(level, level.board,
          (Math.floor(y / GRAIN) - 1) * SIDE + Math.floor(x / GRAIN))) continue;
        // 沿同一列从砂面往下装满，起手前不留悬在半空的散粒。
        const surface = Math.round(.85 + .64 * Math.sin(dx * .33 + .73) + .22 * Math.sin(dx * .93));
        if (dy < surface) continue;
        if (dy < 2 && (dx < 2 - dy || dx >= level.width * GRAIN - 2 + dy)) continue;
        // 三颗星与普通砂走同一套碰撞。它们的滚动让新打开的缺口更好辨认。
        // 浅兜两侧各挑一粒会随第二股砂翻边的星星，轨迹仍由碰撞决定。
        const star = level.pocket ? dy === 4 && streams.has(x) : level.route?.weir ?
          (dy === 3 && (dx === 8 || dx === 34)) || (dy === 4 && dx === 20) :
          dy === 4 && [4, level.width * 4, level.width * GRAIN - 5].includes(dx);
        this.grid[i] = this.grains.push({
          x, y, px: x, py: y, speed: 0, carry: this.random() * .9,
          dx: this.random() * .48 - .24, dy: this.random() * .48 - .24,
          kind: Math.floor(this.random() * 9), star, escaped: false,
          plumb: !!level.pocket && (star || (dy === 4 && scoops.has(x))),
        });
      }
    }
    // 旧对照盘平移了两列、四排，保持原来的随机序列。
    const pad = level.pocket ? 0 : (SIDE - 7) / 2 * GRAIN;
    for (let x = pad; x < WIDTH - pad; x++) this.exits[x] = this.random();
    if (level.route) this.atRest = 25;
  }

  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  copy() {
    const next = new Sand(this.level, false);
    next.grid.set(this.grid);
    next.exits.set(this.exits);
    next.seed = this.seed;
    next.release = this.release;
    next.board = this.board;
    next.surface = this.surface;
    for (let k = 0; k < this.wheels.length; k++) next.wheels[k] = this.wheels[k];
    next.escaped = this.escaped;
    next.atRest = this.atRest;
    next.slots = this.slots;
    for (const g of this.grains) next.grains.push({ ...g });
    return next;
  }

  get settled() { return this.atRest > 24; }

  /** 逻辑格上方还有一整排储砂层。只读真实粒子位置，不把空的布槽当作已进砂。 */
  containsSand(i: number) {
    const x = ((i + SIDE) % SIDE) * GRAIN;
    const y = (Math.floor(i / SIDE) + 1) * GRAIN;
    for (let r = y; r < y + GRAIN; r++) {
      for (let c = x; c < x + GRAIN; c++) if (this.grid[r * WIDTH + c] > 0) return true;
    }
    return false;
  }

  /** 只拆除被消掉的绣片，不在新出现的空位补砂。 */
  setBoard(board: Board, surface?: readonly number[], release = this.release) {
    this.release = release;
    this.board = board;
    this.surface = surface;
    for (let y = 0; y < HEIGHT; y++) {
      const r = Math.floor(y / GRAIN) - 1;
      for (let x = 0; x < WIDTH; x++) {
        const c = Math.floor(x / GRAIN);
        const i = y * WIDTH + x;
        if (this.grid[i] > 0) continue;
        this.grid[i] = (r < 0 || board[r * SIDE + c] !== '.' || (surface && y >= surface[c])) ? WALL : 0;
      }
    }
    for (const rail of rails(this.level)) {
      const x = this.level.left * GRAIN + rail.x;
      for (let k = 0; k < rail.h; k++) {
        const a = (this.level.top * GRAIN + rail.y + k) * WIDTH + x;
        this.grid.fill(WALL, a, a + rail.w);
      }
    }
    this.level.winches.forEach(({ gate }, index) => {
      if (this.wheels[index] >= OPEN_TICK || below(gate) === HEIGHT) return;
      const a = (below(gate) - 1) * WIDTH + leftOf(gate);
      this.grid.fill(WALL, a, a + GRAIN);
    });
    this.grid.fill(WALL, FLOOR);
    // 下落中星砂可以追着绣片移动，布口须等连消全部落定才松开。
    if (surface) { this.atRest = 0; return; }
    this.slots = openings(this.level, board, this.wheels, this.release);
    for (const lip of this.slots) {
      if (lip.open) this.grid.fill(0, FLOOR + lip.left, FLOOR + lip.right);
    }
    this.atRest = 0;
  }

  // 进入小斗的高度才启动木轴。开门时保持所有砂粒的位置、速度与余量。
  private wind() {
    let active = false;
    for (let k = 0; k < this.wheels.length; k++) {
      if (this.wheels[k] >= OPEN_TICK) continue;
      if (!this.wheels[k]) {
        const { scoop } = this.level.winches[k];
        const x = cupEdge(this.level, scoop), y = cupCenter(this.level.winches[k]) - CUP;
        let hit = false;
        for (let r = y; r < y + 2 * CUP; r++) {
          for (let c = x; c < x + CUP; c++) if (this.grid[r * WIDTH + c] > 0) hit = true;
        }
        if (!hit) continue;
      }
      active = true;
      if (++this.wheels[k] === OPEN_TICK) this.setBoard(this.board, this.surface);
    }
    return active;
  }

  /** 试放同一份砂。记录到停稳或出袋的物理步数，供连续交换时平滑赶上。 */
  preview(cells: readonly number[]) {
    const future = this.copy();
    let ticks = 0, wet = false;
    while (ticks < HZ * 9 && !future.settled && !future.escaped) {
      future.step();
      ticks++;
      wet ||= cells.some(i => future.containsSand(i));
    }
    return { ticks, wet, leaving: future.escaped > 0 };
  }

  /** 毛毡上最多滚两粒，绸面滑道在同样落差下能滚四粒。途中逐粒查挡边。 */
  private slope(at: number, x: number, direction: number) {
    const slide = this.level.route?.slide;
    const slick = slide && x >= (this.level.left + slide % 10 - 1) * GRAIN &&
      Math.floor(at / (WIDTH * GRAIN)) === this.level.top + Math.floor(slide / 10);
    for (let k = 1; k <= (slick ? 4 : 2); k++) {
      const n = direction * k;
      if (this.level.pocket?.flow === 'out') {
        const seam = (SIDE >> 1) * GRAIN;
        if ((x < seam) !== (x + n < seam)) break;
      }
      if (x + n < 0 || x + n >= WIDTH || this.grid[at + n] !== 0) break;
      if (this.grid[at + n + WIDTH] === 0) return n;
    }
    return 0;
  }

  // 从底层向上更新，每粒每步只处理一次。出口吞吐只由实际打开的宽度和布口阻力决定。
  step(onSpill?: (grain: Grain) => void) {
    if (this.settled) return;
    let moving = false;
    const cells = this.grid;
    for (let x = 0; x < WIDTH; x++) this.exits[x] = Math.min(1, this.exits[x] + this.level.rate);
    const top = (this.level.pocket ? this.level.top : SIDE - 7) * GRAIN;
    const first = this.level.left * GRAIN, end = first + this.level.width * GRAIN;
    for (let y = HEIGHT - 1; y >= top; y--) {
      const direction = this.random() < .5 ? -1 : 1;
      for (let x = direction === 1 ? first : end - 1; x >= first && x < end; x += direction) {
        const at = y * WIDTH + x;
        const id = cells[at];
        if (id <= 0) continue;
        const g = this.grains[id - 1];
        g.px = x;
        g.py = y;
        let n = 0;
        if (cells[at + WIDTH] !== 0) {
          if (g.plumb) { g.speed = 0; continue; }
          const dir = this.random() < .5 ? 1 : -1;
          n = this.slope(at, x, dir) || this.slope(at, x, -dir);
          if (!n) {
            g.speed = 0;
            continue;
          }
        }
        moving = true;
        // 阻尼较大的浅兜让第一层垫砂和越过矮边的后一股分得开。
        const layer = Math.floor(y / GRAIN) - this.level.top;
        const pocket = this.level.route?.weir && layer > 0 && layer < this.level.height;
        g.speed = pocket ? Math.min(.68, g.speed + .055) : Math.min(2.55, g.speed + .112);
        g.carry += g.speed;
        if (g.carry < 1) continue;
        let dest = at + WIDTH + n;
        g.carry--;
        while (g.carry >= 1 && dest < FLOOR && !cells[dest + WIDTH]) {
          dest += WIDTH;
          g.carry--;
        }
        g.carry %= 1;
        if (dest >= FLOOR && this.exits[x + n] < 1) dest -= WIDTH;
        if (at === dest) continue;
        cells[at] = 0;
        g.x = x + n;
        g.y = Math.floor(dest / WIDTH);
        if (dest >= FLOOR) {
          this.exits[g.x] = 0;
          g.escaped = true;
          this.escaped++;
          onSpill?.(g);
        } else {
          cells[dest] = id;
        }
      }
    }
    if (this.wheels.length && this.wind()) moving = true;
    // 静止一整步代表所有直落和两边的滚动都失败了，继续等不会产生新变化。
    this.atRest = moving ? 0 : this.level.route ? 25 : this.atRest + 1;
  }
}
