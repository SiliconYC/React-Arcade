import test from 'node:test';
import assert from 'node:assert/strict';
import { isPatch, SIDE, type Board } from './board';
import { cascade, fallExchange, pack, settle, stableStart } from './fall';
import { Journey } from './flight';
import { allLegs, trips, type Flight } from './classic';
import { chooseSample, makeSamples } from './samples';

const samples = makeSamples();
const sample = (label: string) => samples.find(s => s.label === label)!;
const at = (l: Flight, code: number) => (l.top + Math.floor(code / 10) - 1) * SIDE + l.left + code % 10 - 1;
const picture = (l: Flight, board: Board) => board.match(new RegExp('.{' + SIDE + '}', 'g'))!.slice(l.top).map(s => s.replaceAll('#', '')).join(' ');
function wait(g: Journey, done: () => boolean) {
  for (let t = 0; !done(); t++) {
    assert.ok(t < 720, '动画未结束');
    g.step();
  }
}
const rest = (g: Journey) => wait(g, () => !g.swap && (g.sand.settled || !!g.outcome));

test('试玩只引用六张原盘。第 22 关入口直达截图段，选第一段也可以', () => {
  assert.equal(trips.length, 60);
  assert.equal(allLegs.length, 110);
  assert.ok(allLegs.every(l => !l.falling));
  assert.deepEqual(samples.map(s => s.label), ['1', '2', '9', '15', '22·1', '22·2']);
  for (const s of samples) {
    assert.equal(s.fixed, trips[s.index].legs[s.leg]);
    assert.equal(s.fall.board, s.fixed.board);
    assert.equal(s.fall.wind, s.fixed.wind);
    assert.equal(s.fall.pins, s.fixed.pins);
    assert.ok(stableStart(s.fall.board));
    for (const rule of ['fixed', 'fall'] as const) {
      const g = new Journey(s[rule]);
      const m = g.preview(...s.opening[rule])!;
      assert.ok(m && g.cost(m) <= g.remaining);
    }
  }
  assert.equal(chooseSample(samples, new URLSearchParams('compare=22')), sample('22·2'));
  assert.equal(chooseSample(samples, new URLSearchParams('compare=22&leg=1')), sample('22·1'));
  assert.equal(chooseSample(samples, new URLSearchParams('compare=59')), sample('22·2'));
});

test('截图首手向左消红心。固定版下三格干槽，下落版绿叶落到底，砂粒紧跟且没有提前过关', () => {
  const s = sample('22·2');
  for (const rule of ['fixed', 'fall'] as const) {
    const l = s[rule], g = new Journey(l);
    assert.equal(picture(l, g.board), 'FLFHH HLLFP FPHFL FHLPH HHPPL');
    const initial = g.sand.copy();
    assert.ok(g.trySwap(at(l, 33), at(l, 32)));
    if (l.falling) {
      wait(g, () => !!g.swap?.fall);
      const { wave } = g.swap!.fall!;
      assert.equal(wave.distance[at(l, 12)], 3);
      assert.equal(wave.distance[at(l, 22)], 3);
      assert.equal(wave.distance.filter(Boolean).length, 2);
      wait(g, () => g.sand.containsSand(at(l, 12)));
      assert.ok(g.swap?.fall && !g.playable);
    }
    rest(g);
    assert.equal(g.remaining, 2);
    assert.equal(g.sand.escaped, 0);
    assert.equal(g.outcome, null);
    assert.equal(g.last!.dry, !l.falling);
    assert.equal(picture(l, g.board), l.falling ? 'F.FHH H.LFP F.PFL FLLPH HLPPL' : 'FLFHH HLLFP F.PFL F.LPH H.PPL');
    assert.equal(g.sand.containsSand(at(l, 32)), !!l.falling);
    assert.equal(g.sand.slots.some(s => s.open), !l.falling);
    assert.equal(g.advice.length, l.falling ? 1 : 2);
    g.undo();
    assert.equal(g.board, l.board);
    assert.deepEqual(g.sand, initial);
    assert.equal(g.pins, l.pins);
    assert.equal(g.remaining, 3);
  }
});

test('靠近袋底的三连引发横梭和自动连消。整手只消费一羽，首粒砂出袋才宣布成功', () => {
  const l = sample('22·2').fall, g = new Journey(l);
  g.trySwap(at(l, 33), at(l, 32));
  wait(g, () => !g.swap);
  const m = g.preview(at(l, 44), at(l, 43))!;
  const waves = cascade(g.pins, m);
  assert.deepEqual(waves.map(w => w.match.cleared.length), [8, 3]);
  assert.equal(waves.at(-1)!.pins.length, 0);
  g.trySwap(m.a, m.b);
  wait(g, () => !g.swap);
  assert.equal(g.turns, 2);
  assert.equal(g.pins.length, 0);
  assert.equal(l.pins.length, 2);
  assert.equal(g.last!.cells.length, 11);
  assert.equal(g.leaving, true);
  assert.equal(g.outcome, null);
  rest(g);
  assert.ok(g.sand.escaped && g.outcome);
});

test('田字飞星与直线四连可以预览。奖励当手结算，回填只使用原有绣片', () => {
  const one = sample('1');
  const fixed = new Journey(one.fixed), fall = new Journey(one.fall);
  assert.equal(fixed.trySwap(...one.opening.fall), false);
  wait(fixed, () => !fixed.swap);
  assert.equal(fixed.turns, 0);
  const square = fall.preview(...one.opening.fall)!;
  assert.equal(square.sweeps![0].shape, 'square');
  assert.equal(square.sweeps![0].extra.length, 1);
  assert.equal(new Set(square.cleared).size, 5);
  assert.deepEqual(fall.preview(square.b, square.a)?.sweeps, square.sweeps);
  const s = sample('15'), g = new Journey(s.fall);
  const m = g.preview(...s.opening.fall)!;
  assert.equal(m.sweeps![0].shape, 'row');
  assert.deepEqual(m.sweeps![0].extra, [at(s.fall, 15)]);
  const planned = settle(s.fall, g.pins, m);
  assert.ok(g.trySwap(m.a, m.b));
  rest(g);
  assert.equal(g.board, planned.board);
  assert.equal(g.sand.escaped, 0);
  assert.equal(g.turns, 1);
  assert.equal(g.pins.length, 0);
  assert.ok(g.arrival.charms?.length);
  g.undo();
  assert.equal(g.pins.length, s.fixed.pins.length);
  assert.equal(g.turns, 0);
});

test('不补新片、不跨墙、不改变同列顺序，不能通过空位或斜向触发组合', () => {
  const board = Array.from('H.L#F.P'.padEnd(SIDE, '#'), c => '###' + c + '#'.repeat(SIDE - 4)).join('');
  const packed = pack(board);
  assert.equal(packed.board.match(new RegExp('.{' + SIDE + '}', 'g'))!.slice(0, 7).map(row => row[3]).join(''), '.HL#.FP');
  assert.deepEqual([...packed.board].filter(isPatch), [...board].filter(isPatch));
  assert.equal(pack(packed.board).farthest, 0);
  const l = sample('22·2').fall;
  assert.equal(fallExchange(l.pins, l.board, at(l, 33), at(l, 22)), null);
  assert.equal(fallExchange(l.pins, l.board, at(l, 11), at(l, 13)), null);
  assert.equal(fallExchange(l.pins, l.board, at(l, 21), at(l, 21)), null);
  assert.equal(fallExchange(l.pins, l.board, at(l, 11), at(l, 11) - SIDE), null);
});

test('重排只拨动既有绣片，不加步、不跳过下落。可撤回，也可用最后一羽接通出口', () => {
  const l = sample('22·2').fall, g = new Journey(l);
  g.trySwap(at(l, 33), at(l, 32));
  rest(g);
  const prior = g.board, sand = g.sand.copy();
  for (let round = 0; round < 2; round++) {
    g.trySwap(at(l, 33), at(l, 43));
    wait(g, () => g.shuffling);
    const old = g.board;
    assert.ok(!g.playable);
    rest(g);
    assert.equal([...old].filter((c, i) => g.board[i] !== c).length, 2);
    assert.deepEqual([...g.board].sort(), [...old].sort());
    assert.equal(g.remaining, 1);
    assert.equal(g.advice.length, 1);
    if (!round) {
      g.undo();
      assert.equal(g.board, prior);
      assert.deepEqual(g.sand, sand);
    }
  }
  const m = g.advice.next!;
  g.trySwap(m.a, m.b);
  rest(g);
  assert.ok(g.outcome && g.sand.escaped);
  assert.equal(g.remaining, 0);
  assert.ok(!g.docked);
});

test('看一手允许中途接管。提示不会代玩，演示也只提交首手', () => {
  const s = sample('22·2'), g = new Journey(s.fall);
  g.demonstrate(...s.opening.fall);
  for (let k = 0; k < 45; k++) g.step();
  g.interrupt();
  g.suggest();
  for (let k = 0; k < 290; k++) g.step();
  assert.equal(g.turns, 0);
  g.demonstrate(...s.opening.fall);
  for (let k = 0; k < 490; k++) g.step();
  assert.equal(g.turns, 1);
  assert.equal(g.playable, true);
});
