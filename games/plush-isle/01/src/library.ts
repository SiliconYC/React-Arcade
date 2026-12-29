import { stories, type Trip } from './game/levels';
import type { Photo } from './game/spec';
import type { RecordBook } from './progress';
import type { Arrival } from './game/flight';

export interface MapPage {
  title: string;
  shown: Trip[];
  region: Trip[];
  encore?: string;
  target: number;
}

/** 地区和翻页是两层不同的概念。超过一页时，照片、三个星级和番外都按整个地区计算。
 * 带独立番外的章节有自己的星星目标，不能和相邻章节挤在同一页。 */
export function pagesOf(levels: Trip[]) {
  const regions: Trip[][] = [];
  for (const trip of levels) {
    let region = regions.at(-1);
    const prior = region?.at(-1)?.chapter;
    const next = trip.chapter;
    if (!region || !prior || prior.area !== next.area || (prior !== next && (prior.encore || next.encore))) {
      region = [];
      regions.push(region);
    }
    region.push(trip);
  }
  const pages: MapPage[] = [];
  for (const region of regions) {
    const first = region[0].chapter;
    const title = region.at(-1)!.chapter === first ? first.title : '绒绒岛';
    for (let i = 0; i < region.length; i += 12) {
      pages.push({ title, region, shown: region.slice(i, i + 12),
        encore: first.encore, target: first.threshold ?? region.length * 3 });
    }
  }
  return pages;
}

export function keepsakes({ region, encore, target }: MapPage, book: RecordBook) {
  const frames: Photo[] = [];
  let total = 0;
  for (const { spec, index } of region) {
    if (spec.entry && (book.rescued[index] || !frames.length)) frames.push(...stories[spec.entry].frames);
    if (!book.rescued[index]) continue;
    const medal = book.medals?.[spec.id];
    total += medal?.stars ?? 3;
    frames.push(spec.photo);
    const outro = medal?.relay && spec.bonusOutro ? spec.bonusOutro : spec.outro;
    if (outro) frames.push(...stories[outro].frames);
  }
  const bonus = encore && total >= target ? stories[encore] : undefined;
  if (bonus) frames.push(...bonus.frames);
  return { frames, total, bonus };
}

/** 只在首次拿到新绣扣或刚够本章星数时，把对应的布扣别到通关照片上。
 * 重新玩这一关仍能从航图进入收藏，不重复弹出奖励。 */
export function rewardsOf(t: Trip, result: Arrival, before: RecordBook, after: RecordBook) {
  const charm = result.charms?.find(id => !before.collected?.includes(id) && after.collected?.includes(id));
  const { encore, threshold, levels } = t.chapter;
  const points = (book: RecordBook) => levels.reduce((n, l) => n + (book.medals?.[l.id]?.stars ?? 0), 0);
  const goal = threshold ?? levels.length * 3;
  const gift = encore && points(before) < goal && points(after) >= goal ? encore : undefined;
  return { charm, gift };
}
