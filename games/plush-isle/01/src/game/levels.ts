import chaptersData from '../data/campaign.json' with { type: 'json' };
import routesData from '../../../../../docs/games/plush-isle/01/routes.json' with { type: 'json' };
import { compileCampaign } from './compile';
import type { ChapterSpec } from './spec';
export * from './compile';

export const chapters = chaptersData as unknown as ChapterSpec[];
export const trips = compileCampaign(chapters);
// 单段第一次打开才解码该段的提示，加载航图时不求解、也不解析其它关的路线。
const maps = routesData as Record<string, string[]>;
for (const trip of trips) trip.legs.forEach((level, i) => {
  if (!level.pocket) return;
  const data = maps[trip.spec.id]?.[i];
  if (!data) throw Error(level.name + ' 缺少路线图，请重建提示');
  let cache: number[][] | undefined;
  Object.defineProperty(level, 'chart', { get: () => cache ??= JSON.parse(data) });
});
export const flights = trips.map(trip => trip.legs[0]);
export const allLegs = trips.flatMap(trip => trip.legs);
