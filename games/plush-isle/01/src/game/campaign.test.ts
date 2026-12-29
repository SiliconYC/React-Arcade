import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chapters, albums, cast, compileCampaign, compileLeg, trips, allLegs, type Flight } from './classic';
import { items, placePin, powered, exchange } from './items';
import { row, col, move, SIDE, type Move } from './board';
import type { ChapterSpec, LegSpec } from './spec';
import { advise } from './hint';
import { threadAt } from './feedback';
import { Journey } from './flight';
import { keepsakes, pagesOf } from '../library';
import { decisions, expedition, strategies, streak, study } from '../../tools/difficulty';
import { inspectDraft } from '../../tools/wet-run';

const first = trips.find(t => t.legs.some(l => l.pins.length))!;
// 单测使用固定盘面，关卡换盘时不改变绣样的边界与命中样本。
const swatch = compileLeg({
  rows: ['LLHHP', 'LLPHF', 'FHPFH', 'LFLPL', 'HPLHL'], example: [34, 35], route: { prepare: true },
});
const cell = (l: Flight, n: number) => (l.top + Math.floor(n / 10) - 1) * SIDE + l.left + n % 10 - 1;
const code = (l: Flight, i: number) => (row(i) - l.top + 1) * 10 + col(i) - l.left + 1;

test('编关只改数据，移到另一章时继承角色、背景和提示策略，编排对象不被改写', () => {
  const sample: ChapterSpec[] = [{ ...first.chapter, id: 'custom', threshold: 2, hints: 'request',
    levels: [{ ...first.spec, id: 'custom-start', name: '新关卡' }] }];
  const old = JSON.stringify(sample);
  const [t] = compileCampaign(sample);
  assert.equal(t.spec.name, '新关卡');
  assert.equal(t.legs[0].hints, 'request');
  assert.equal(t.legs[0].board, first.legs[0].board);
  assert.deepEqual(t.legs[0].pins, first.legs[0].pins);
  assert.equal(t.cast, first.cast);
  assert.equal(t.sky, first.sky);
  assert.equal(JSON.stringify(sample), old);
});

test('错误的盘面、坐标、木轮、绣扣、分镜、编号和奖励门槛在加载阶段被拒绝', () => {
  const spec = first.spec.legs[0];
  const badLeg = (overrides: Partial<LegSpec>, why: RegExp) => assert.throws(() => compileLeg({ ...spec, ...overrides }), why);
  badLeg({ rows: ['HHH', 'FFF', 'LLL'] }, /成线/);
  badLeg({ rows: ['FHH', 'FFF', 'FL'] }, /尺寸/);
  badLeg({ rows: ['HFL', 'FLH', 'LHF'] }, /开局无可消/);
  badLeg({ example: [11, 12] }, /无法成线/);
  badLeg({ wind: 0 }, /风羽/);
  badLeg({ route: { slide: 95 } }, /越界/);
  badLeg({ route: { wheels: [[23, 51]] } }, /贴边/);
  badLeg({ route: { sequence: [[31, 22]] } }, /相邻/);
  badLeg({ route: { wheels: [[11, 51], [15, 51]] } }, /重叠/);
  badLeg({ route: { pleats: [5] } }, /越界/);
  badLeg({ pins: [[22, 'none']] }, /未知道具/);
  badLeg({ pins: [[11, 'kite'], [11, 'fan']] }, /重叠/);
  const misspelled = { ...spec, winds: 3 };
  badLeg(misspelled, /未知字段/);
  const pair = (entry: typeof first.spec) => compileCampaign([{ ...first.chapter, threshold: 2, levels: [entry] }]);
  assert.throws(() => pair({ ...first.spec, entry: 'unwritten' }), /分镜/);
  assert.throws(() => pair({ ...first.spec, thumbnail: ['opening', 100] }), /缩略图/);
  assert.throws(() => pair({ ...first.spec, crew: 'missing' }), /乘客/);
  assert.throws(() => compileCampaign([{ ...first.chapter, threshold: 37 }]), /星数/);
  assert.throws(() => compileCampaign([{ ...first.chapter, levels: [...first.chapter.levels, first.spec] }]), /重复/);
});

test('图集、乘客和场景均有离线资源。图标位置唯一且落在绣扣图集内', () => {
  const ids = new Set([...Object.keys(albums), ...trips.map(t => t.sky),
    ...Object.values(cast).flatMap(c => [c.portrait, c.happy, c.fleet ?? 'minis'])]);
  for (const id of ids) assert.ok(existsSync(new URL('../../../../../docs/games/plush-isle/01/art/' + id + '.webp', import.meta.url)), id);
  const icons = new Set<number>();
  for (const item of Object.values(items)) {
    assert.ok(item.name && item.note && item.icon >= 0 && item.icon < 12 && !icons.has(item.icon));
    icons.add(item.icon);
    assert.ok(!!item.pattern !== !!item.target);
  }
});

test('飞行搭档在横屏也能逐一认出，三只小兔的领结不共用同一个远景', () => {
  const balloons = Object.values(cast).map(c => (c.fleet ?? 'minis') + ':' + (c.mini ?? 0));
  assert.equal(new Set(balloons).size, balloons.length);
  assert.deepEqual(trips.slice(0, 3).map(t => [t.spec.passenger, t.cast.mini]),
    [['兔兔', 3], ['糯米', 4], ['桃桃', 5]]);
});

test('试盘室和命令行共用验收标准，教学盘可试走，风羽预算过高和过低都能定位', () => {
  const trial = inspectDraft(trips[0].legs[0]);
  assert.equal(trial.error, undefined);
  assert.equal(trial.actual.paths, trial.stats.paths);
  assert.ok(trial.actual.minSpill >= 20);
  const l = first.legs[0];
  const { stats, actual, error } = inspectDraft(l);
  assert.equal(error, undefined);
  assert.equal(actual.paths, stats.paths);
  assert.ok(stats.shortest > 1);
  assert.equal(inspectDraft({ ...l, wind: stats.shortest - 1 }).error,
    '原配风羽不够，至少需要 ' + stats.shortest + ' 羽。');
  assert.equal(inspectDraft({ ...l, wind: stats.longest + 1 }).error,
    '最长只需 ' + stats.longest + ' 手，可减少风羽。');
});

test('四章的 72 幅故事画在全星相册中均可看到，每幅只出现一次，横竖屏背景齐备', () => {
  const book = { muted: true, rescued: trips.map(() => true) };
  const frames = new Set<string>();
  for (const page of pagesOf(trips).filter(p => p.encore && p.shown[0] === p.region[0])) {
    const album = keepsakes(page, book);
    assert.equal(album.total, page.region.length * 3);
    assert.ok(album.bonus, page.title);
    for (const t of page.region) {
      assert.ok(album.frames.includes(t.spec.photo), t.spec.name);
      assert.ok(existsSync(new URL('../../../../../docs/games/plush-isle/01/art/' + t.sky + '-tall.webp', import.meta.url)), t.sky);
    }
    for (const [sheet, i] of album.frames) {
      const id = sheet + '/' + i;
      assert.ok(!frames.has(id), '重复分镜 ' + id);
      frames.add(id);
    }
  }
  // 后续新增岛屿时可追加图集，一并检查分镜是否漏接。
  for (const sheet of ['maila', 'mailb', 'tidea', 'tideb', 'snowa', 'snowb', 'staratlas', 'stardusk'])
    for (let i = 0; i < 9; i++) assert.ok(frames.has(sheet + '/' + i), sheet + '/' + i);
});

test('十二种绣样的中央、角落和裁边规则，锚可越过中间绣片，飞梭不能绕到下一排', () => {
  const l = swatch;
  const stamp = (id: string, at = 33) => placePin(id, cell(l, at), l.board).stencil.map(i => code(l, i));
  const expected: Record<string, number[]> = {
    shuttle: [31, 32, 34, 35], dart: [43, 53], kite: [23, 32, 34, 43],
    fan: [42, 43, 44], anchor: [43, 53], shell: [34, 43, 44],
    frost: [22, 24, 42, 44], bell: [11, 22, 44, 55], horseshoe: [],
    rocket: [13, 23], prism: [13, 22, 24, 31, 35], bloom: [22, 23, 24, 32, 34, 42, 43, 44],
  };
  for (const [id, positions] of Object.entries(expected)) assert.deepEqual(stamp(id), positions, id);
  assert.deepEqual(stamp('anchor', 13), [43, 53]);
  assert.deepEqual(stamp('shuttle', 35), [31, 32, 33, 34]);
  assert.deepEqual(stamp('shell', 55), []);
  assert.deepEqual(stamp('bloom', 11), [12, 21, 22]);
});

test('先消普通三连，后按扣座传递。多个绣样打同一格只计一次，已脱落的道具不会重放', () => {
  const l = swatch, { board } = l;
  const base = move(board, ...l.example)!;
  const pin = (id: string, n: number) => placePin(id, cell(l, n), board);
  const pins = [pin('kite', 31), pin('dart', 11), pin('shuttle', 14)];
  const full = powered(pins, board, base);
  assert.deepEqual(full.fired?.map(f => f.item), ['shuttle', 'dart', 'kite']);
  assert.deepEqual(full.cleared.slice(0, 3), base.cleared);
  assert.equal(full.cleared.length, new Set(full.cleared).size);
  for (const i of full.cleared) assert.equal(full.after[i], '.');
  assert.equal(exchange({ ...l, pins }, board, base.b, base.a)?.after, full.after);
  const again: Move = { a: 0, b: 1, cleared: [], after: full.after };
  assert.equal(powered(pins, full.after, again), again);
});

test('吸铁石按交换后颜色吸走仍在盘上的两枚，等距时从上到下、从左到右', () => {
  const l = swatch;
  const base = move(l.board, ...l.example)!;
  const i = cell(l, 34);
  assert.ok(base.cleared.includes(i));
  const pin = placePin('horseshoe', i, l.board);
  const after = powered([pin], l.board, base);
  const extra = after.fired![0].extra;
  assert.deepEqual(extra.map(j => code(l, j)), [32, 54]);
  for (const j of extra) assert.equal(l.board[j], l.board[cell(l, 35)]);
});

test('每种新绣扣都有一关示范，轻点的预演与真正可执行的交换吻合，不改变盘面', () => {
  const learned = new Set<string>();
  for (const l of allLegs) {
    const game = new Journey(l);
    for (const p of l.pins) {
      if (!learned.has(p.item)) {
        assert.ok(game.firstLook, p.item);
        assert.ok(game.advice.next?.fired?.some(f => f.cell === p.cell && f.extra.length), p.item);
        learned.add(p.item);
      }
      const m = threadAt(game, p.cell);
      if (m) {
        assert.ok(m.fired?.some(f => f.cell === p.cell && f.extra.length));
        assert.equal(exchange(l, l.board, m.a, m.b)?.after, m.after);
        assert.ok(1 + advise(l, m.after).length <= game.remaining);
      }
    }
    assert.ok(game.turns === 0 && game.board === l.board);
  }
  assert.deepEqual(learned, new Set(Object.keys(items)));
});

test('逐段穷举到出砂。每个有效分支都有出路，道具能起效，借到最长手数时所有策略都可通过', () => {
  const layouts = new Set<string>();
  for (const l of allLegs.filter(l => l.wind)) {
    const s = study(l), cap = l.wind!;
    assert.ok(s.shortest > 0 && s.shortest <= cap && cap <= s.longest, l.name);
    assert.equal(s.fired.size, l.pins.length, l.name);
    assert.ok(s.first.length >= 2 && s.first.length <= 7 && s.choicePoints > 0, l.name);
    for (const k of strategies) {
      assert.ok(Math.abs(1 - s.pass(s.longest)[k]) < 1e-9);
      assert.ok(s.attempts(cap)[k] <= 1 + s.longest - cap + 1e-9);
    }
    const rows = Array.from({ length: l.height }, (_, i) => {
      const a = (l.top + i) * SIDE + l.left;
      return l.board.slice(a, a + l.width);
    });
    const mirror = rows.map(s => s.split('').reverse().join('')).join('/');
    const variants = new Set<string>();
    for (const board of [rows.join('/'), mirror]) {
      const colors = new Map<string, number>();
      const key = board.replace(/[FLPH]/g, c => {
        if (!colors.has(c)) colors.set(c, colors.size);
        return String(colors.get(c));
      });
      assert.ok(!layouts.has(key), '重复或仅换色镜像 ' + l.name);
      variants.add(key);
    }
    for (const key of variants) layouts.add(key);
  }
});

test('前三关免费练习，第六关能选错，第十关前靠单一习惯很难一路过关。跟完演示也一样', () => {
  const data = trips.slice(0, 10).map(t => expedition(t.legs));
  for (const t of trips.slice(0, 3)) assert.ok(t.legs.every(l => !l.wind));
  assert.ok(trips.slice(3).every(t => t.legs.every(l => l.wind && l.hints === 'request')));
  assert.equal(trips.findIndex(t => t.legs.length > 1), 9);
  assert.ok(data[5].decisions >= 2 && data[9].decisions >= 4 && data[9].shortest >= 6);
  for (const mode of ['normal', 'demo'] as const) {
    const rates = data.map(d => d[mode]);
    assert.ok(streak(rates.slice(0, 5)).precise > .8, '开始计步时保留适应空间');
    assert.ok(streak(rates.slice(0, 9)).precise < .4);
    const pass = streak(rates);
    assert.ok(pass.random < .01 && pass.largest < .01 && pass.charm < .01);
    assert.ok(pass.downhill < .08 && pass.lookahead < .10);
    assert.ok(pass.mix > 0 && pass.mix < .08 && pass.precise > .12 && pass.precise < .25);
  }
});

test('普通重试守住已过段落。第十关原配重试两次后通过的概率逐段计算', () => {
  const data = trips.slice(0, 10).map(t => expedition(t.legs));
  const relay = data.at(-1)!;
  const [a, b] = relay.parts.map(p => p.normal.precise);
  const clear = (p: number) => p + (1 - p) * p + (1 - p) ** 2 * p;
  assert.ok(Math.abs(relay.withinThree.precise - clear(a) * clear(b)) < 1e-9);
  assert.ok(relay.withinThree.precise > clear(a * b));
  const pass = streak(data.map(s => s.withinThree));
  assert.ok(pass.precise > .90 && pass.mix > .5 && pass.random < .05);
});

test('关键选择只数走错会超支的分岔。顺序不同但同样能到达时不算，风羽不足时无解', () => {
  const l = trips[5].legs[0];
  assert.equal(decisions(l, 2), Infinity);
  assert.equal(decisions(l, 3), 3);
  assert.equal(decisions(l, study(l).longest), 0);
  const end = trips[11].legs.at(-1)!;
  assert.ok(study(end).paths >= 2 && decisions(end) === 0);
});

test('月灯邮局末关要把绣扣接起来。织星工坊末段提前拉最大连动会多花一羽', () => {
  const mail = trips.find(t => t.spec.id === 'mail-12')!;
  const delivery = expedition(mail.legs);
  assert.ok(delivery.shortest >= 7 && delivery.decisions >= 4);
  assert.ok(delivery.normal.random < .1 && delivery.normal.precise > .55);
  const [p] = delivery.parts;
  const turnsWith = (items: string) => p.first.find(({ move }) =>
    move.fired?.filter(f => f.extra.length).map(f => f.item).join('+') === items)!.cost;
  assert.ok(turnsWith('kite') > p.cap && turnsWith('shuttle+kite') <= p.cap);

  const home = trips.find(t => t.spec.id === 'star-12')!.legs.at(-1)!;
  const choices = study(home).first;
  const largest = Math.max(...choices.map(c => c.move.cleared.length));
  const tempting = choices.filter(c => c.move.cleared.length === largest);
  assert.ok(tempting.every(c => c.cost > home.wind! && (c.move.fired?.length ?? 0) >= 2));
  assert.ok(choices.some(c => c.cost <= home.wind!));
});

test('各章需要判断的次数和手数渐增。章内有缓冲，选对路线仍能首过，绕路不必整关重来', () => {
  const regions = chapters.map(ch => trips.filter(t => t.chapter === ch && t.legs.some(l => l.wind)))
    .filter(r => r.length);
  let previous: { random: number; mix: number; precise: number; length: number; choices: number } | undefined;
  let flexible = 0;
  for (const region of regions) {
    const data = region.map(t => expedition(t.legs));
    const mean = (f: (s: typeof data[number]) => number) => data.reduce((n, d) => n + f(d), 0) / data.length;
    const random = mean(s => s.normal.random), mix = mean(s => s.normal.mix), precise = mean(s => s.normal.precise);
    const length = mean(s => s.shortest), choices = mean(s => s.decisions);
    if (previous) {
      assert.ok(previous.random > random && previous.random - random < .15);
      assert.ok(previous.mix > mix && previous.mix - mix < .12);
      assert.ok(previous.precise > precise && previous.precise - precise < .08);
      assert.ok(length > previous.length && choices > previous.choices);
    }
    assert.ok(mean(s => s.normal.downhill) - random > .3);
    assert.ok(data.at(-1)!.normal.mix < data[0].normal.mix);
    assert.ok(data.some((d, i) => i && d.normal.mix - data[i - 1].normal.mix > .06));
    for (const [k, d] of data.entries()) {
      const name = region[k].spec.name;
      if (k) assert.ok(data[k - 1].normal.precise - d.normal.precise <= .18, name);
      assert.ok(d.decisions >= 1 && Number.isFinite(d.decisions), name);
      assert.ok(d.normal.downhill >= .20 && d.normal.downhill >= d.normal.random - 1e-9, name);
      assert.ok(d.normal.lookahead >= .24 && d.normal.lookahead > d.normal.random, name);
      assert.ok(d.normal.mix >= .20 && d.normal.precise >= .50 && d.retries.mix < 1.25, name);
      assert.ok(d.withinThree.mix >= .75 && d.withinThree.precise >= .94, name);
      if (d.wind > d.shortest) flexible++;
    }
    previous = { random, mix, precise, length, choices };
  }
  assert.ok(flexible >= regions.flat().length / 2);
});
