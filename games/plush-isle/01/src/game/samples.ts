import { SIDE, move } from './board';
import { fallExchange, stableStart } from './fall';
import { trips, type Flight } from './classic';
import type { Pair } from './spec';

/** 关号、段号、演示首手用关表的 1 起始坐标，原航程和试盘只共享只读数据。 */
const list: [number, number, string, Pair, Pair?][] = [
  [1, 1, '田字飞星', [22, 23], [13, 23]],
  [2, 1, '小漏斗', [11, 12]],
  [9, 1, '水车开门', [12, 22]],
  [15, 1, '四连牵线', [22, 12]],
  [22, 1, '连锁落块', [43, 44]],
  [22, 2, '红心与绿叶', [33, 32]],
];

export type Rule = 'fixed' | 'fall';
export interface Sample {
  index: number;
  leg: number;
  title: string;
  label: string;
  fixed: Flight;
  fall: Flight;
  opening: Record<Rule, Pair>;
}

export function makeSamples(): Sample[] {
  return list.map(([id, part, title, pair, alternate]) => {
    const trip = trips[id - 1];
    const fixed = trip.legs[part - 1];
    const at = (code: number) => (fixed.top + Math.floor(code / 10) - 1) * SIDE + fixed.left + code % 10 - 1;
    const convert = (p: Pair): Pair => [at(p[0]), at(p[1])];
    const opening = { fixed: convert(pair), fall: convert(alternate ?? pair) };
    const label = String(id) + (trip.legs.length > 1 ? '·' + part : '');
    const fall: Flight = {
      ...fixed, falling: true, route: fixed.route ?? {},
      preferred: [opening.fall, ...fixed.preferred],
    };
    // 砂已经在开局空位内。只挑列底压实、无现成连线和田字的盘，不在玩家眼前偷偷改开局。
    if (!stableStart(fixed.board) || !move(fixed.board, ...opening.fixed) ||
      !fallExchange(fall.pins, fall.board, ...opening.fall)) throw new Error('试盘开局或示范失效 ' + label);
    return { index: id - 1, leg: part - 1, title, label, fixed, fall, opening };
  });
}

export function chooseSample(samples: Sample[], query: URLSearchParams) {
  const id = Number(query.get('compare')) || 22;
  const part = Number(query.get('leg')) || (id === 22 ? 2 : 1);
  return samples.find(s => s.index + 1 === id && s.leg + 1 === part) ??
    samples.find(s => s.index + 1 === id) ?? samples.find(s => s.label === '22·2')!;
}
