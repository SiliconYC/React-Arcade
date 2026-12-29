import { type Board, type Move, row, col, validateBoard } from '../src/game/board';
import { advise } from '../src/game/hint';
import { branches, exchange } from '../src/game/items';
import { type Flight } from '../src/game/levels';
import { GRAIN, HEIGHT, HZ, Sand } from '../src/game/sand';
import { study } from './difficulty';

export const cellNumber = (l: Flight, i: number) => (row(i) - l.top + 1) * 10 + col(i) - l.left + 1;

/** 每条路线各自保留粒子和轮轴状态。相同盘面可能来自不同开口顺序，不能按盘面去重。
 * 即使本次手数用完也继续验证，覆盖所有借风后能走到的末端。 */
export function wetRun(l: Flight, thorough = true, terminal?: (path: Move[]) => void) {
  let calls = 0, paths = 0, minSpill = Infinity, maxTicks = 0, dry = 0, blocked = 0;
  const exits = new Set<number>();
  const volume = new Sand(l).grains.length;
  const wheels = new Set<number>();
  const path: Move[] = [];
  function fail(why: string): never {
    throw new Error(l.name + ' ' + why + ' ' + path.map(m =>
      cellNumber(l, m.a) + '-' + cellNumber(l, m.b)).join(' '));
  }
  function visit(board: Board, sand: Sand) {
    const help = advise(l, board);
    if (help.connected !== (sand.escaped > 0)) fail('砂流与提示终点不同');
    if (sand.grains.length !== volume) fail('砂量异常');
    if (sand.escaped) {
      if (help.next || help.length !== 0 || !path.length) fail('提前起飞');
      paths++;
      for (let k = 0; k < HZ / 2; k++) sand.step();
      minSpill = Math.min(minSpill, sand.escaped);
      for (const g of sand.grains) if (g.escaped) {
        exits.add(Math.floor(g.x / GRAIN) - l.left + 1);
        if (g.y < HEIGHT || !sand.slots.some(s => s.open && s.left <= g.x && s.right > g.x)) fail('穿过未开布口');
      }
      terminal?.(path.slice());
      return;
    }
    const opts = branches(l, board);
    if (!opts.length || !help.next || !Number.isFinite(help.length)) fail('没有下一手');
    const nextBoard = help.next!.after;
    if (advise(l, nextBoard).length + 1 !== help.length ||
      !opts.some(m => m.after === nextBoard) || help.choices.length !== opts.length) fail('提示不是最短路线');
    for (const m of opts) {
      path.push(m);
      if (thorough && (!validateBoard(m.after) || exchange(l, board, m.b, m.a)?.after !== m.after)) fail('反向不一致');
      const next = sand.copy();
      next.setBoard(m.after);
      const forecast = thorough ? next.preview(m.cleared) : undefined;
      let wet = false, ticks = 0;
      while (!next.escaped && !next.settled && ticks < HZ * 9) {
        next.step();
        ticks++;
        wet ||= m.cleared.some(i => next.containsSand(i));
      }
      if (ticks >= HZ * 9) fail('超时');
      if (forecast && (forecast.ticks !== ticks || forecast.wet !== wet || forecast.leaving !== !!next.escaped)) fail('预演不符');
      for (const [k, w] of l.winches.entries()) {
        if (next.wheels[k]) wheels.add(k);
        if (!next.wheels[k] && next.containsSand(w.gate)) blocked |= 1 << k;
      }
      calls++;
      dry += +!wet;
      maxTicks = Math.max(maxTicks, ticks);
      visit(m.after, next);
      path.pop();
    }
  }
  visit(l.board, new Sand(l));
  return { paths, calls, minSpill, maxTicks, dry, blocked, wheels: wheels.size, exits: [...exits] };
}

/** 试盘室和命令行对草稿采用同一验收规则。先验解，再对所有方向和连动核对真实砂粒。
 * 旧教学盘也可逐路检查，连续换手的精确时序另由 test:routes 重放。 */
export function inspectDraft(l: Flight) {
  const stats = study(l);
  if (!stats.shortest) throw new Error('开局已经接通出口。');
  if (!Number.isFinite(stats.shortest)) throw new Error('盘面没有出路。');
  if (stats.fired.size !== l.pins.length) throw new Error('有绣扣在所有路线中都不起效。');
  const actual = wetRun(l);
  if (actual.paths !== stats.paths) throw new Error('出砂路线数与提示不符。');
  if (actual.minSpill < 20) throw new Error('有走法出砂后半秒内漏出不足 20 粒。');
  if (actual.wheels !== l.winches.length) throw new Error('木轮没有可接砂的路径。');
  const error = l.wind && l.wind < stats.shortest ? '原配风羽不够，至少需要 ' + stats.shortest + ' 羽。' :
    l.wind && l.wind > stats.longest ? '最长只需 ' + stats.longest + ' 手，可减少风羽。' : undefined;
  return { stats, actual, error };
}
