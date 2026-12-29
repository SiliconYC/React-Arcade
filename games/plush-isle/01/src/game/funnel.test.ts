import test from 'node:test';
import assert from 'node:assert/strict';
import { Journey, type Cue } from './flight';
import { SIDE, move, moves, type Move } from './board';
import { flights, oldCell } from './classic';
import { demonstration, narration, targets } from './feedback';
import { HZ } from './sand';

const [first, funnel, fork] = flights;
function wait(game: Journey, ticks: number) {
  for (let n = 0; n < ticks; ++n) game.step();
}
const pair = (m?: Move) => m && [m.a, m.b];

test('第一关很快演示一手，其他三种交换同样有效，既不代走也不锁格', () => {
  for (const opening of moves(first.board)) {
    const game = new Journey(first);
    wait(game, 37);
    assert.deepEqual(pair(game.help), [oldCell(37), oldCell(38)]);
    assert.ok(game.guideAge < 0);
    wait(game, 5 * HZ);
    assert.ok(game.guideAge > 0);
    assert.equal(game.board, first.board);
    assert.equal(game.turns, 0);
    assert.ok(game.trySwap(opening.b, opening.a));
    assert.equal(game.help, undefined);
    wait(game, HZ);
    assert.equal(game.outcome, 'flying');
  }
});

test('第二关先观察，约三秒轻提、五秒演示。动作让开，等多久都不会输', () => {
  const game = new Journey(funnel);
  wait(game, HZ * 3 - 1);
  assert.equal(game.help, undefined);
  wait(game, 2);
  assert.deepEqual(pair(game.help), [oldCell(29), oldCell(22)]);
  assert.equal(narration(game, -1), '');
  assert.ok(game.guideAge < 0);
  wait(game, HZ * 2);
  assert.ok(game.guideAge > 0);
  assert.equal(narration(game, -1), '第2行第1列，蓝花向上推一格。');
  game.interrupt();
  assert.equal(game.help, undefined);
  assert.ok(game.trySwap(oldCell(29), oldCell(22)));
  wait(game, HZ * 60 * 5);
  assert.equal(game.outcome, null);
  assert.equal(game.sand.escaped, 0);
  assert.ok(game.sand.containsSand(oldCell(22)));
  assert.deepEqual(pair(game.help), [oldCell(29), oldCell(30)]);
  assert.equal(narration(game, -1), '第2行第1列，绿叶向右推一格。');
  assert.ok(game.trySwap(oldCell(29), oldCell(30)));
  wait(game, HZ);
  assert.equal(game.outcome, 'flying');
});

test('先开左边的另外一种走法也有自己的提示，未消绣片仍留在扣座上', () => {
  const game = new Journey(funnel);
  game.suggest();
  assert.ok(game.manualHint);
  assert.ok(game.trySwap(oldCell(22), oldCell(23)));
  wait(game, HZ);
  assert.deepEqual(game.last?.cells, [oldCell(22), oldCell(29), oldCell(36)]);
  assert.ok(game.sand.containsSand(oldCell(36)));
  assert.equal(game.board[oldCell(23)], 'L');
  assert.equal(game.board[oldCell(30)], 'H');
  assert.ok(!game.manualHint && !game.help);
  game.suggest();
  assert.deepEqual(pair(game.help), [oldCell(23), oldCell(30)]);
  assert.ok(game.trySwap(oldCell(30), oldCell(23)));
  wait(game, 2 * HZ);
  assert.equal(game.outcome, 'flying');
});

test('提示可随时请求和打断。手势与读屏沿着点选的那一侧，不能把人带回左边', () => {
  const cues: Cue[] = [];
  const game = new Journey(fork, { cue: cue => cues.push(cue) });
  game.suggest();
  assert.ok(game.guideAge >= 0);
  assert.deepEqual(pair(game.help), [oldCell(43), oldCell(36)]);
  assert.deepEqual(pair(demonstration(game, oldCell(46))), [oldCell(46), oldCell(39)]);
  assert.deepEqual(pair(demonstration(game, oldCell(39))), [oldCell(39), oldCell(46)]);
  assert.equal(narration(game, oldCell(39)), '第3行第4列，绿叶向下推一格。');
  assert.equal(demonstration(game, oldCell(22)), undefined);
  game.interrupt();
  assert.deepEqual(cues, ['hint']);
  assert.ok(!game.help && !game.manualHint && !game.canUndo);
  assert.ok(game.trySwap(oldCell(46), oldCell(39)));
  wait(game, HZ);
  game.suggest();
  assert.deepEqual(pair(game.help), [oldCell(46), oldCell(45)]);
});

test('第三关开完左边可以改走右边，开完右边也能改走左边，提前求助不改变布局', () => {
  for (const start of [[[oldCell(43), oldCell(36)], [oldCell(46), oldCell(39)]], [[oldCell(46), oldCell(39)], [oldCell(43), oldCell(36)]]]) {
    for (const [a, b] of [[oldCell(43), oldCell(44)], [oldCell(46), oldCell(45)]]) {
      const game = new Journey(fork);
      for (const [i, j] of [...start, [a, b]]) {
        const before = game.board;
        game.suggest();
        assert.equal(game.board, before);
        assert.ok(game.trySwap(i, j));
        wait(game, HZ * 2);
      }
      assert.equal(game.turns, 3);
      assert.equal(game.outcome, 'flying');
    }
  }
});

test('每个可到达盘面，线头准确标出左右上下可消方向，不暗示无效相邻交换', () => {
  for (const level of flights) {
    const game = new Journey(level);
    const pending = new Set([game.board]);
    for (const board of pending) {
      const options = moves(board);
      for (let i = 0; i < board.length; ++i) {
        const adjacent = [-SIDE, SIDE, -1, 1].map(d => i + d).filter(j => move(board, i, j));
        assert.deepEqual(targets(options, i).sort(), adjacent.sort());
      }
      for (const m of options) pending.add(m.after);
    }
  }
});

test('没成线的交换原路回弹。不能在动画中抢走另一枚，也不会增加步数或松开布口', () => {
  const cues: Cue[] = [];
  const game = new Journey(first, { cue: cue => cues.push(cue) });
  const original = game.sand.copy();
  assert.ok(!game.trySwap(oldCell(29), oldCell(30)));
  assert.ok(game.swap && !game.swap.match);
  assert.equal(game.trySwap(oldCell(37), oldCell(38)), false);
  wait(game, HZ);
  assert.equal(game.turns, 0);
  assert.deepEqual(game.sand, original);
  assert.equal(game.board, first.board);
  assert.deepEqual(cues, ['return']);
  assert.ok(game.trySwap(oldCell(37), oldCell(38)));
  assert.ok(!game.trySwap(oldCell(30), oldCell(31)));
});

test('可选的撤回精确恢复上一步的砂、随机序列及绣片，重新选路无需再求助', () => {
  const game = new Journey(fork);
  assert.ok(game.trySwap(oldCell(43), oldCell(36)));
  wait(game, 34);
  assert.equal(game.turns, 1);
  const before = game.sand.copy(), board = game.board;
  assert.ok(game.trySwap(oldCell(46), oldCell(39)));
  wait(game, HZ);
  game.undo();
  assert.equal(game.turns, 1);
  assert.equal(game.board, board);
  assert.deepEqual(game.sand, before);
  for (let n = 0; n < HZ; ++n) before.step();
  wait(game, HZ);
  assert.deepEqual(game.sand, before);
  game.undo();
  assert.equal(game.turns, 0);
  assert.equal(game.board, fork.board);
  assert.equal(game.canUndo, false);
  assert.ok(game.trySwap(oldCell(46), oldCell(39)));
  wait(game, HZ);
  assert.ok(game.trySwap(oldCell(46), oldCell(45)));
  wait(game, HZ);
  assert.equal(game.outcome, 'flying');
});

test('打通砂路与实际获救分开。最后一粒扣子松开后不再引导或接收操作，首粒越界当帧锁胜', () => {
  const cues: Cue[] = [], burst: number[] = [];
  const game = new Journey(first, { cue: cue => cues.push(cue), burst: cell => burst.push(cell) });
  assert.ok(game.trySwap(oldCell(37), oldCell(38)));
  wait(game, 32);
  assert.deepEqual(burst, [oldCell(31), oldCell(38), oldCell(45)]);
  assert.ok(game.advice.connected);
  assert.equal(game.sand.escaped, 0);
  assert.equal(game.outcome, null);
  assert.ok(!game.canUndo && !game.canSuggest);
  game.suggest();
  game.undo();
  assert.equal(game.turns, 1);
  assert.equal(game.help, undefined);
  for (let i = 0; i < HZ && !game.sand.escaped; ++i) {
    assert.equal(game.outcome, null);
    game.step();
  }
  assert.ok(game.sand.escaped > 0);
  assert.equal(game.outcome, 'flying');
  assert.equal(game.finishAge, 0);
  wait(game, HZ * 5);
  assert.deepEqual(cues, ['swap', 'pop', 'unhook', 'unhook', 'flying']);
  assert.equal(game.outcome, 'flying');
});
