import test from 'node:test';
import assert from 'node:assert/strict';
import { COUNT, SIDE, adjacent, col, isPatch, row, type Board } from './board';
import { compileLeg } from './compile';
import { fallChoices, fallExchange, pack, stableStart } from './fall';
import { action, clearTo, firstGoals, options, playPocket, ready, unlocked } from './pocket';
import { Journey } from './flight';
import { follow } from './hint';
import { trips, allLegs, type Flight } from './levels';
import { measure, slotAt } from '../view/layout';
import { GRAIN, Sand, HZ, openings } from './sand';
import { OPEN_TICK } from './hardware';
import { movement } from '../view/falling';

function grid(rows: string[]) {
  const src = Array<string>(COUNT).fill('#');
  for (let y = 0; y < rows.length; y++) {
    for (const [x, c] of [...rows[y]].entries()) src[(SIDE - rows.length + y) * SIDE + 1 + x] = c;
  }
  return src.join('');
}

test('直落、左靠、右靠、分流都只压实原有绣片，空槽和挡边不参与交换', () => {
  const before = grid(['H..P.L.M','..F.H.C.','M.C..F.H']);
  const cases = {
    down: ['........','H.F..L.M','M.CPHFCH'],
    left: ['HPLM....','FHC.....','MCFH....'],
    right: ['....HPLM','.....FHC','....MCFH'],
    out: ['HP....LM','F.....HC','MC....FH'],
  } as const;
  for (const flow of ['down','left','right','out'] as const) {
    const result = pack(before, flow);
    assert.equal(result.board, grid([...cases[flow]]), flow);
    assert.equal(pack(result.board, flow).farthest, 0);
    for (let i = 0; i < COUNT; i++) if (isPatch(before[i])) {
      const dest = i + result.shift[i];
      assert.equal(result.board[dest], before[i]);
      assert.equal(result.distance[i], Math.abs(col(i) - col(dest)) + Math.abs(row(i) - row(dest)));
    }
  }
  assert.equal(pack(grid(['L.H#P.C.']), 'right').board, grid(['.LH#..PC']));
});

test('五连只拆同色，交叉额外拆周围，反向交换与正向完全等效', () => {
  const line = grid(['...H....','.HHFHH..','...C...H']);
  const a = (SIDE - 3) * SIDE + 4;
  assert.ok(stableStart(line, 'left') === false);
  const m = fallExchange([], line, a, a + SIDE, true)!;
  assert.equal(m.sweeps?.[0].shape, 'prism');
  assert.equal(m.cleared.length, 6);
  assert.equal(m.after[a], 'F');
  assert.equal(m.after[a + 2 * SIDE], 'C');
  const cross = grid(['..FHL...','..HLH...','..MHC...','...H....']);
  const b = (SIDE - 4) * SIDE + 4;
  const t = fallExchange([], cross, b + SIDE, b, true)!;
  assert.ok(t.sweeps?.some(s => s.shape === 'puff'));
  assert.equal(t.cleared.length, 10);
  assert.equal(new Set(t.cleared).size, t.cleared.length);
  assert.deepEqual(fallExchange([], cross, b, b + SIDE, true)?.cleared, t.cleared);
  assert.equal(action(b, b + SIDE), action(b + SIDE, b));
});

test('关表会拒绝无效方向、分流奇数列、越界出口、空位上的缎带与无法收齐的目标', () => {
  const spec = { rows: ['FLFH', 'HFLL','LHLF'], route: {}, pocket: { flow: 'down', exits: [1] } } as const;
  const checked = { ...spec, rows: [...spec.rows], pocket: { ...spec.pocket, exits: [1] } };
  assert.throws(() => compileLeg({ ...checked, pocket: { flow: 'up' as 'down', exits: [1] } }), /方向/);
  assert.throws(() => compileLeg({ ...checked, rows: ['FHF','LFL','HLF'], pocket: { flow: 'out', exits: [1] } }), /方向/);
  assert.throws(() => compileLeg({ ...checked, pocket: { flow: 'down', exits: [5] } }), /出口/);
  assert.throws(() => compileLeg({ ...checked, rows: ['.LFH','HFLL','LHLF'], pocket: { flow: 'down', exits: [1], bows: [[11,1]] } }), /缎带/);
  assert.throws(() => compileLeg({ ...checked, pocket: { flow: 'down', exits: [1], collect: ['C', 4] } }), /收集/);
  const withWheel = (s: number, g: number) => ({ ...checked, route: { wheels: [[s,g] as [number, number]] } });
  assert.throws(() => compileLeg(withWheel(11,21)), /袋底出口/);
  assert.throws(() => compileLeg(withWheel(11,32)), /袋底出口/);
  assert.throws(() => compileLeg({ ...withWheel(11,31), rows: ['.LFH','HFLL','LHLF'] }), /已接通/);
  assert.doesNotThrow(() => compileLeg(withWheel(11,31)));
});

test('全部航段启用落块和路线表。第一手可自由试，原配风羽有确定路线，不靠借风或撤回', () => {
  assert.equal(trips.length, 60);
  assert.equal(allLegs.length, 110);
  assert.deepEqual(new Set(allLegs.map(l => l.pocket?.flow)), new Set(['down', 'left', 'right', 'out']));
  const shapes = new Set<string>();
  for (const t of trips) for (const l of t.legs) {
    const line = l.chart?.[0];
    assert.ok(l.falling && l.pocket && line && stableStart(l.board, l.pocket.flow));
    assert.ok(!ready(l, { board: l.board, pins: l.pins, goals: firstGoals(l) }));
    assert.ok(line[0] >= 1 && line[0] <= (l.wind ?? Infinity));
    assert.equal(action(...l.example), line[1]);
    const game = new Journey(l);
    assert.ok(game.playable && game.canSuggest && game.advice.next && game.shortest === line[0]);
    assert.equal(game.cost(game.advice.next), game.shortest);
    assert.equal(game.advice.choices.length, fallChoices(l.pins, l.board, true).length);
    for (const m of game.advice.choices) {
      assert.ok(adjacent(m.a, m.b));
      assert.ok(game.cost(m) <= game.remaining, l.name + ' 起手便失去胜机');
      for (const s of m.sweeps ?? []) shapes.add(s.shape);
    }
  }
  assert.ok(shapes.has('square') && shapes.has('puff') && shapes.has('row') && shapes.has('column'));
});

test('每个出口有直落重星，隔断的横向空槽不悬砂。锁扣跟目标同步，木轮另行结算', () => {
  for (const level of allLegs) {
    const initial = new Sand(level);
    assert.equal(initial.slots.length, level.mouths.length);
    assert.ok(initial.slots.every(s => !s.open));
    assert.deepEqual(initial.grains.filter(g => g.star).map(g => Math.floor(g.x / GRAIN)), level.mouths);
    for (const g of initial.grains) {
      const c = Math.floor(g.x / GRAIN);
      const r = Math.floor(g.y / GRAIN) - 1;
      if (r >= level.top) assert.ok(clearTo(level, level.board, r * SIDE + c));
      if (g.star) assert.ok(g.plumb);
    }
    assert.equal(unlocked(firstGoals(level)), !(level.pocket!.collect || level.pocket!.bows?.length));
  }
});

test('同一根棉绳束住所有标记口。少一只木轮或图案未齐，空列也不能放砂', () => {
  const wheels = allLegs.filter(l => l.winches.length && l.mouths.length > 1);
  assert.ok(wheels.some(l => l.winches.length === 2));
  for (const l of wheels) {
    const empty = [...l.board].map(c => isPatch(c) ? '.' : c).join('');
    const full = l.winches.map(() => OPEN_TICK);
    for (const [i] of l.winches.entries()) {
      const waiting = full.slice();
      waiting[i]--;
      assert.ok(openings(l,empty,waiting).every(t => !t.open));
    }
    assert.ok(openings(l,empty,full,false).every(t => !t.open));
    for (const x of l.mouths) {
      const board = [...l.board].map((c,i) => col(i) === x && isPatch(c) ? '.' : c).join('');
      const mouths = openings(l,board,full);
      assert.equal(mouths.filter(t => t.open).length,1);
      assert.equal(Math.floor(mouths.find(t => t.open)!.left / GRAIN), x);
    }
  }
});

test('竖屏 8 列铺到边缘，完整保留首尾格与四向拖动。桌面大横屏留出四条边框', () => {
  for (const level of allLegs) for (const [w,h] of [[320,505], [360,577], [390,760], [430,832], [568,320], [1280,700]]) {
    const m = measure(w,h,w === 568,level);
    if (w < 500 && level.width === 8) {
      assert.ok(m.flush);
      assert.equal(m.unit, w / level.width);
      assert.ok(m.unit >= 40);
      assert.equal(m.x, 0);
    }
    if (w >= 1000) assert.ok(!m.flush && m.x > .35 * m.unit);
    assert.ok(m.y + (level.height + 1.37) * m.unit <= h + .001, level.name + ' 布口被截去');
    for (let y = 0; y < level.height; y++) for (let x = 0; x < level.width; x++) {
      const k = (y + level.top) * SIDE + level.left + x;
      assert.equal(slotAt(m, m.x + (x + .01) * m.unit, m.y + (y + 1.01) * m.unit), k);
      assert.equal(slotAt(m, m.x + (x + .99) * m.unit, m.y + (y + 1.99) * m.unit), k);
    }
  }
});

test('矮横屏储砂层中的金星要完整露出，目标布签不能盖住星尖', () => {
  for (const l of allLegs) for (const [w,h] of [[568,320], [667,375], [844,390]]) {
    const m = measure(w,h,true,l);
    const band = 1 - m.trim;
    // 金星中心在储砂层第 5 个粒子格，布签下沿与星尖之间需要留空。
    const center = band * 4.5 / 8;
    const badge = l.pocket!.collect || l.pocket!.bows?.length ? .2 : .09;
    assert.ok(center - .285 >= badge, l.name + ' 星尖被上沿遮挡');
    assert.ok(center + .285 <= band, l.name + ' 金星压到第一排');
    assert.ok(m.unit >= 28 && m.y + (l.height + 1.42) * m.unit <= h, l.name + ' 出口或绣片被截去');
  }
});

function idle(g: Journey) {
  for (let i = 0; i < 12 * HZ; i++) {
    if (!g.swap && (!g.leaving || g.outcome)) return;
    g.step();
  }
  assert.fail(g.level.name + ' 未结束');
}

test('横向底布、绣片与道具同向滑行。反向提交、撤回、再走同一手，连锁与目标完全一致', () => {
  for (const flow of ['down','left','right','out']) {
    const l = allLegs.find(l => l.pocket?.flow === flow && (l.chart![0][0] > 1))!;
    const game = new Journey(l);
    const m = game.advice.next!;
    const before = game.sand.copy();
    const t = playPocket(l, game, m);
    assert.ok(game.trySwap(m.b,m.a));
    for (let i = 0; game.swap && i < HZ * 8; i++) {
      const play = game.swap;
      if (play.fall && play.fall.age > .01) {
        const { distance, shift } = play.fall.wave;
        for (const [i, n] of distance.entries()) {
          if (!n) continue;
          const { dx, dy } = movement(play,i,false);
          assert.ok(Math.abs(dx) + Math.abs(dy) <= n + .0001);
          if (flow === 'down') assert.ok(dx === 0 && dy > 0);
          else assert.ok(dy === 0 && dx * shift[i] > 0);
        }
      }
      game.step();
    }
    assert.ok(game.canUndo);
    assert.equal(game.board, t.board);
    assert.deepEqual(game.goals, t.goals);
    assert.deepEqual(game.pins, t.pins);
    assert.equal(game.turns, 1);
    assert.equal(game.advice.length, l.chart![follow(l,0,m)][0]);
    game.undo();
    assert.equal(game.turns, 0);
    assert.equal(game.board, l.board);
    assert.deepEqual(game.sand.grains, before.grains);
    assert.deepEqual(game.goals, firstGoals(l));
    assert.ok(game.trySwap(m.a,m.b));
    idle(game);
    assert.equal(game.board, t.board);
    assert.deepEqual(game.goals, t.goals);
  }
});

test('失去最后一条路线时给出风羽反馈。绝不能把无解盘交还输入，也不能提前判最后一手失败', () => {
  let wind = 0, spent = 0, last = 0;
  for (const l of allLegs.filter(x => x.wind)) {
    const g = new Journey(l);
    while (g.playable) {
      const list = options(g);
      assert.ok(list.length && g.canSuggest && g.cost(g.advice.next!) <= g.remaining);
      const m = list.find(m => g.cost(m) === g.remaining)
        ?? list.find(m => g.cost(m) > g.remaining) ?? g.advice.next!;
      const cost = g.cost(m), left = g.remaining;
      assert.ok(g.trySwap(m.a, m.b));
      idle(g);
      if (cost > left) assert.ok(g.docked && !g.playable);
      if (left === 1 && cost === 1) {
        assert.ok(g.outcome && g.sand.escaped && !g.exhausted);
        last++;
      }
    }
    assert.ok(!g.stranded);
    if (g.headwind) wind++;
    if (g.docked && !g.remaining) spent++;
    if (!g.docked) assert.ok(g.outcome && g.sand.escaped);
  }
  assert.ok(wind && last, [wind, spent, last].join('/'));
});
