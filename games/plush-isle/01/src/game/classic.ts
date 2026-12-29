import { SIDE } from './board';
import archive from '../data/classic.json' with { type: 'json' };
import { compileCampaign } from './compile';
import type { ChapterSpec } from './spec';

// 旧版对照盘与验证脚本使用冻结的关表。正常航程只选 levels 导出的关卡。
/** 对照试验最初按 7×7 记录的点位，换算到同一块布上的新内部编号。 */
export const oldCell = (i: number) => (Math.floor(i / 7) + SIDE - 7) * SIDE + i % 7 + (SIDE - 7) / 2;
export * from './compile';
export const chapters = archive as unknown as ChapterSpec[];
export const trips = compileCampaign(chapters);
export const flights = trips.map(t => t.legs[0]);
export const allLegs = trips.flatMap(t => t.legs);
