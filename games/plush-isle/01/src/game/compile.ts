import albumData from '../data/albums.json' with { type: 'json' };
import castData from '../data/crew.json' with { type: 'json' };
import episodeData from '../data/stories.json' with { type: 'json' };
import { fallChoices, fallExchange, stableStart } from './fall';
import { SIDE, adjacent, isColor, isPatch, move, moves, validateBoard, type Board } from './board';
import { placePin, type Pin } from './items';
import type { Cast, ChapterSpec, PocketSpec, Episode, LegSpec, Photo, Route, TripSpec } from './spec';

export const albums: Record<string, number> = albumData;
export const cast: Record<string, Cast> = castData;

function isPhoto(raw: unknown): raw is Photo {
  return Array.isArray(raw) && raw.length === 3 && typeof raw[0] === 'string' &&
    Number.isInteger(raw[1]) && raw[1] >= 0 && raw[1] < albums[raw[0]] ** 2 && typeof raw[2] === 'string' && !!raw[2];
}

export const stories: Record<string, Episode> = Object.fromEntries(
  Object.entries(episodeData).map(([id, story]) => {
    const frames: unknown[] = story.frames;
    ensure(story.title && story.action && frames.length && frames.every(isPhoto), '分镜格式错误 ' + id);
    return [id, { ...story, frames }];
  }),
);

/** 木轮伸入 scoop 这格的侧边，棉绳另一端的布门横在 gate 的下沿。 */
export interface Winch { scoop: number; gate: number; low: boolean }

export interface Flight {
  name: string;
  bunny: string;
  board: Board;
  /** 正式航程和独立落块试盘都开启，旧版固定盘保留原规则。 */
  falling?: boolean;
  pocket?: PocketSpec;
  /** 预先验证过的路线索引。只含仍能按步数完成的路径。 */
  chart?: number[][];
  /** 可交换矩形在物理格中的范围。上一行装星砂，下面正好落在袋底。 */
  left: number;
  top: number;
  width: number;
  height: number;
  mouths: number[];
  hem: number;
  rate: number;
  demonstrate: boolean;
  hints?: ChapterSpec['hints'];
  route?: Route;
  wind?: number;
  pins: Pin[];
  winches: Winch[];
  preferred: number[][];
  /** 最短路线并列时优先演示的那一手，不限制输入。 */
  example: readonly [number, number];
}

export interface Trip {
  index: number;
  chapter: ChapterSpec;
  spec: TripSpec;
  cast: Cast;
  sky: string;
  legs: Flight[];
}

function ensure(ok: unknown, what: string): asserts ok {
  if (!ok) throw new Error(what);
}

function keys(value: object, allowed: string, context: string) {
  ensure(value && typeof value === 'object' && !Array.isArray(value), context + ' 应当是对象');
  const names = allowed.split(' ');
  for (const key of Object.keys(value)) ensure(names.includes(key), context + ' 未知字段 ' + key);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function compileLeg(data: LegSpec, name = '试盘', bunny = '兔兔'): Flight {
  keys(data, 'rows route wind demonstrate example pins pocket', name);
  const { rows, route, wind, pocket, demonstrate = false } = data;
  ensure(Array.isArray(rows) && typeof demonstrate === 'boolean', name + ' 请检查 rows 和 demonstrate');
  if (route !== undefined) {
    keys(route, 'weir slide pleats wheels sequence prepare', name + ' 路线');
    for (const option of [route.weir, route.prepare])
      ensure(option === undefined || typeof option === 'boolean', name + ' 路线开关须为布尔值');
  }
  for (const list of [route?.pleats, route?.wheels, route?.sequence, data.pins])
    ensure(list === undefined || Array.isArray(list), name + ' 路线和道具列表格式有误');
  const width = rows?.[0]?.length, height = rows?.length;
  ensure(width >= 3 && width <= (pocket ? 8 : 5) && height >= 3 && height <= (pocket ? 9 : 6) &&
    rows.every(line => typeof line === 'string' && line.length === width && (pocket ? /^[HLFPMCB.]+$/ : /^[HLFP.]+$/).test(line)), name + ' 盘面尺寸或绣片有误');
  const left = Math.floor((SIDE - width) / 2), top = SIDE - height;
  const wall = '#'.repeat(left), right = '#'.repeat(SIDE - width - left);
  const at = (cell: number) => {
    const y = Math.floor(cell / 10), x = cell % 10;
    ensure(Number.isInteger(cell) && y >= 1 && y <= height && x >= 1 && x <= width, name + ' 越界 ' + cell);
    return (top + y - 1) * SIDE + left + x - 1;
  };
  const board = [...Array<string>(top).fill('.'.repeat(width)), ...rows]
    .map(line => wall + line + right).join('');
  ensure(validateBoard(board), name + ' 开局已成线');
  if (pocket) {
    keys(pocket, 'flow exits collect bows', name + ' 布袋');
    ensure(['down', 'left', 'right', 'out'].includes(pocket.flow) && (pocket.flow !== 'out' || width % 2 === 0), name + ' 方向错误');
    ensure(Array.isArray(pocket.exits) && pocket.exits.length && new Set(pocket.exits).size === pocket.exits.length &&
      pocket.exits.every(x => Number.isInteger(x) && x >= 1 && x <= width), name + ' 出口错误');
    ensure(stableStart(board, pocket.flow) && !!route && !route.weir && !route.slide && !route.pleats, name + ' 开局悬空或已有组合');
    if (pocket.collect) {
      const [color, target] = pocket.collect;
      ensure(isColor(color) && Number.isInteger(target) && target > 0 && [...board].filter(c => c === color).length >= target,
        name + ' 收集目标错误');
    }
    const ties = new Set<number>();
    for (const [cell, layers] of pocket.bows ?? []) {
      ensure(isColor(board[at(cell)]) && !ties.has(cell) && (layers === 1 || layers === 2), name + ' 缎带错误');
      ties.add(cell);
    }
  }
  // 交换是否合法只取决于盘面，先报告盘面错误，再核验附着在它上面的道具。
  const start = pocket ? fallChoices([], board, true)[0] : moves(board)[0];
  ensure(start, name + ' 开局无可消组合');
  const pins = (data.pins ?? []).map(config => {
    ensure(Array.isArray(config) && config.length === 2 && hasText(config[1]), name + ' 道具格式有误');
    const [code, item] = config;
    const cell = at(code);
    ensure(isColor(board[cell]), name + ' 道具落在空位或独立绣片 ' + code);
    ensure(!pocket || item !== 'bloom', name + ' 繁星花请直接在盘面标 B');
    return placePin(item, cell, board);
  });
  ensure(new Set(pins.map(p => p.cell)).size === pins.length, name + ' 道具重叠');
  // 繁星花独占一格，不隐藏底色。与普通绣扣共用命中、连锁和收藏流程。
  for (let i = 0; i < board.length; i++) if (board[i] === 'B') pins.push(placePin('bloom', i, board));
  const pair = (p: number[]): [number, number] => {
    ensure(Array.isArray(p) && p.length === 2 && adjacent(at(p[0]), at(p[1])), name + ' 示范需要相邻两格');
    return [at(p[0]), at(p[1])];
  };
  const example: [number, number] = data.example === undefined ? [start.a, start.b] : pair(data.example);
  ensure(pocket ? fallExchange(pins, board, ...example, true) : move(board, ...example), name + ' 演示无法成线');
  if (wind !== undefined) ensure(Number.isInteger(wind) && wind > 0 && !!route, name + ' 风羽配置有误');
  if (route?.slide !== undefined) {
    at(route.slide);
    ensure(route.slide % 10 < width, name + ' 滑道需要右侧空间');
  }
  if (route?.pleats) ensure(new Set(route.pleats).size === route.pleats.length, name + ' 浅褶重叠');
  for (const c of route?.pleats ?? []) ensure(Number.isInteger(c) && c > 0 && c < width, name + ' 浅褶越界');
  const winches = (route?.wheels ?? []).map(config => {
    ensure(Array.isArray(config) && [2, 3].includes(config.length), name + ' 木轮格式有误');
    const [s, g, height] = config;
    ensure((s % 10 === 1 || s % 10 === width) && (height === undefined || height === 'low'), name + ' 木轮必须贴边');
    return { scoop: at(s), gate: at(g), low: height === 'low' };
  });
  ensure(winches.length <= 2 && new Set(winches.map(w => w.gate)).size === winches.length, name + ' 布门重叠');
  ensure(new Set(winches.map(w => w.scoop)).size === winches.length, name + ' 木轮重叠');
  if (pocket && winches.length) {
    ensure(pocket.flow === 'down', name + ' 木轮只能装在直落袋');
    ensure(winches.every(w => w.gate >= SIDE * (SIDE - 1) && pocket.exits.includes(w.gate % SIDE - left + 1)),
      name + ' 布门必须对准袋底出口');
    ensure(winches.every(w => isPatch(board[w.scoop])), name + ' 木轮开局已接通');
  }
  return {
    name, bunny, board, left, top, width, height, route, wind, pins, winches,
    ...(pocket && { falling: true, pocket }),
    preferred: [example, ...(route?.sequence ?? []).map(pair)],
    mouths: pocket ? pocket.exits.map(c => c - 1 + left).sort((a, b) => a - b) : Array.from({ length: width }, (_, i) => left + i),
    hem: 1, rate: .5, demonstrate, example,
  };
}

export function compileCampaign(source: ChapterSpec[]): Trip[] {
  const ids = new Set<string>();
  const result: Trip[] = [];
  ensure(Array.isArray(source) && source.length, '没有章节');
  for (const chapter of source) {
    keys(chapter, 'id title area crew sky threshold encore hints levels', '章节');
    ensure(hasText(chapter.title) && Number.isInteger(chapter.area) && chapter.area > 0, chapter.id + ' 无效的章节或地区');
    ensure(Array.isArray(chapter.levels) && chapter.levels.length > 0 && hasText(chapter.id) && !ids.has(chapter.id), '空章节或重名 ' + chapter.id);
    ids.add(chapter.id);
    if (chapter.hints !== undefined) ensure(['idle', 'request'].includes(chapter.hints), chapter.id + ' 未知提示方式');
    if (chapter.threshold !== undefined) ensure(chapter.encore && Number.isInteger(chapter.threshold) &&
      chapter.threshold > 0 && chapter.threshold <= chapter.levels.length * 3, chapter.id + ' 番外星数超界');
    for (const spec of chapter.levels) {
      keys(spec, 'id name passenger crew nest entry outro bonusOutro forward sky thumbnail photo feature keepsake legs', chapter.title);
      const { id, name, passenger, legs } = spec;
      ensure(id && /^[a-z][\w-]*$/.test(id) && !ids.has(id), '无效或重复的关卡 ID ' + id);
      ids.add(id);
      const crew = spec.crew ?? chapter.crew;
      ensure(crew && Object.hasOwn(cast, crew), name + ' 没有对应乘客 ' + crew);
      for (const story of [spec.entry, spec.outro, spec.bonusOutro, chapter.encore]) {
        if (story) ensure(Object.hasOwn(stories, story) && stories[story].frames.length, name + ' 找不到分镜 ' + story);
      }
      ensure(hasText(name) && hasText(passenger) && Array.isArray(legs) && legs.length &&
        isPhoto(spec.photo), id + ' 未填写完整');
      if (spec.thumbnail !== undefined) ensure(Array.isArray(spec.thumbnail) && isPhoto([...spec.thumbnail, passenger]), id + ' 缩略图错误');
      if (spec.feature !== undefined) ensure(['relay', 'turns'].includes(spec.feature), id + ' 未知结算方式');
      if (spec.nest !== undefined) ensure(cast[crew].nest !== undefined && Number.isInteger(spec.nest)
        && spec.nest >= 0 && spec.nest <= 2, id + ' 鸟巢格式错误');
      if (legs.length > 1) ensure(legs.every(l => l.wind !== undefined), id + ' 多段关卡每段都需要风羽');
      result.push({ index: result.length, chapter, spec, cast: cast[crew],
        sky: spec.sky ?? chapter.sky ?? 'sky',
        legs: legs.map(leg => ({ ...compileLeg(leg, name, passenger), hints: chapter.hints })),
      });
    }
  }
  return result;
}
