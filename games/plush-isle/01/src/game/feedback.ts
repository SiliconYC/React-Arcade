import { items } from './items';
import { col, row, swappedCell, type Move } from './board';
import type { Journey } from './flight';

/** 轻点布扣时只描一条确实能触发它的路线。保持玩家当前的风羽预算，不诱导走进必停的分支。
 * 不能直接换这枚绣片也可以经别处的三连、其他绣扣牵动它。 */
export function threadAt(game: Journey, cell: number) {
  if (cell < 0 || !game.playable || !game.pins.some(pin => pin.cell === cell)) return;
  const hasThread = (m?: Move) => m?.fired?.some(f =>
    f.cell === (game.level.pocket ? swappedCell(cell, m.a, m.b) : cell) && f.extra.length);
  const { next, choices, length } = game.advice;
  if (hasThread(next)) return next;
  let best: Move | undefined;
  let cost = Infinity;
  for (const m of choices) {
    if (!hasThread(m)) continue;
    const turns = game.cost(m);
    if (turns < cost && turns <= Math.max(length, game.remaining)) { cost = turns; best = m; }
  }
  return best;
}

/** 拿起后只给真能消除的邻格露线头。反向推这对绣片也应有相同的反馈。 */
export function targets(choices: readonly Move[], origin: number): number[] {
  const result: number[] = [];
  for (const m of choices) {
    if (m.a === origin) result.push(m.b);
    if (m.b === origin) result.push(m.a);
  }
  return result;
}

/** 点选后等了一会儿，沿着玩家已选的这枚演示，避免提示把人拽到另一条路。 */
export function demonstration(game: Journey, selected: number) {
  const preferred = game.help;
  if (!preferred || selected < 0) return preferred;
  const thread = threadAt(game, selected);
  if (thread) return thread;
  const hasOrigin = (m: Move) => m.a === selected || m.b === selected;
  const m = hasOrigin(preferred) ? preferred : game.advice.choices.find(candidate =>
    hasOrigin(candidate) && (!game.level.wind ||
      game.cost(candidate) <= Math.max(game.remaining, game.advice.length)));
  if (!m) return;
  return selected === m.a ? m : { ...m, a: m.b, b: m.a };
}

// 文字只交给读屏。画面依靠手势、针脚以及缺口里的砂指明该往哪儿推。
export function narration(game: Journey, selected: number, trial = false) {
  if (game.outcome) return game.level.wind ? '顺利到站。' : game.level.bunny + '获救了。';
  if (game.shuffling) return '风吹动两片绣片，重新排列。';
  if (game.headwind) return '这一条路的风羽不够，可重试本段。';
  if (game.stranded) return '没有可消组合，可以重试。';
  if (game.exhausted) return trial ? '风停了，可以重试或换一种模式。' : '风停了，可以重试或借一羽风。';
  if (!Number.isFinite(game.shortfall)) return '剩余风羽不够。可以重试本段。';
  if (game.shortfall) return '还差' + game.shortfall + '羽。可重玩本段或撤回。';
  if (game.leaving) return '袋底已经打通。';
  const m = demonstration(game, selected);
  if (!m || game.guideAge < 0) return game.last?.dry ? '布口已翻开。' : game.turns ? '星砂落进了缺口。' : '';
  const { left, top } = game.level;
  const at = (i: number) => '第' + (row(i) - top + 1) + '行第' + (col(i) - left + 1) + '列';
  const patch = game.board[m.a] === 'B' ? '繁星花' : game.board[m.a] === 'L' ? '绿叶' : game.board[m.a] === 'F' ? '蓝花' : game.board[m.a] === 'P' ? '紫蝶' :
    game.board[m.a] === 'M' ? '弯月' : game.board[m.a] === 'C' ? '白云' : '红心';
  const direction = m.b === m.a + 1 ? '右' : m.b === m.a - 1 ? '左' : m.b < m.a ? '上' : '下';
  const shapes = m.sweeps?.map(s => s.shape === 'square' ? '布星帮忙打开一列' :
    s.shape === 'prism' ? '拆开同色' : s.shape === 'puff' ? '拆开周围' : '沿线拆开').join('、');
  const effect = m.fired?.filter(f => f.extra.length).map(f =>
    f.item === 'bloom' && game.level.pocket ? '繁星花炸开周围' : items[f.item].name).join('、');
  return at(m.a) + '，' + patch + '向' + direction + '推一格。' + (shapes ? shapes + '。' : '') + (effect ? '触发' + effect + '。' : '');
}
