import test from 'node:test';
import assert from 'node:assert/strict';
import { SIDE, adjacent, isPatch, move, moves, validateBoard, type Board, type Move } from './board';
import { Journey } from './flight';
import { advise } from './hint';
import { flights, oldCell as translate, type Flight } from './classic';
import { GRAIN, HEIGHT, HZ, Sand, WIDTH } from './sand';

const nursery = flights.slice(0, 3);
const [first, funnel, fork] = nursery;

test('开局的活扣没有预消，交换不会从行尾绕到下一行，也不能拖动空位和袋墙', () => {
  for (const level of flights) {
    assert.ok(validateBoard(level.board));
    assert.ok(moves(level.board).length > 0);
    assert.ok(!move(level.board, -1, 0));
    assert.ok(!move(level.board, SIDE - 1, SIDE));
    assert.ok(!move(level.board, 0, SIDE + 1));
    for (const m of moves(level.board)) {
      assert.ok(adjacent(m.a, m.b));
      assert.ok(isPatch(level.board[m.a]) && isPatch(level.board[m.b]));
      assert.ok(m.cleared.length >= 3);
      assert.equal(new Set(m.cleared).size, m.cleared.length);
      assert.equal(move(level.board, m.b, m.a)?.after, m.after);
      assert.ok(validateBoard(m.after));
    }
  }
  assert.ok(!validateBoard('H'.repeat(SIDE * SIDE)));
  assert.ok(!adjacent(SIDE - 1, SIDE));
});

test('第一趟把红心推到中间，三颗心依次松开。没有任何其他绣片回填', () => {
  const { after, cleared } = move(first.board, translate(37), translate(38))!;
  assert.deepEqual(cleared, [31, 38, 45].map(translate));
  for (let i = 0; i < after.length; i++) {
    assert.equal(after[i], i === translate(37) ? 'L' : cleared.includes(i) ? '.' : first.board[i]);
  }
});

test('盘面与讨论图逐格一致。每列下方都有布口，星砂全在画面内', () => {
  const designs = ['LFHLF/FHLFH/LHHFF', 'LFFL/FHHL/FLHF/LLFF', 'L..H/LHLH/HHLL/LFFH'];
  assert.equal(nursery.length, designs.length);
  for (const [index, level] of nursery.entries()) {
    const rows = level.board.match(new RegExp('.{' + SIDE + '}', 'g'))!.slice(level.top).map(r => r.slice(level.left, level.left + level.width));
    assert.equal(rows.join('/'), designs[index]);
    const sand = new Sand(level);
    assert.equal(sand.slots.length, level.width);
    assert.ok(sand.slots.every(s => !s.open));
    assert.equal(sand.grains.filter(g => g.star).length, 3);
    for (const g of sand.grains) {
      assert.ok(g.y >= level.top * GRAIN && g.y < HEIGHT);
      assert.ok(g.x >= level.left * GRAIN && g.x < (level.left + level.width) * GRAIN);
    }
  }
});

function verifyGrains(level: Flight, board: Board, sand: Sand) {
  const cells = new Set<number>();
  for (const g of sand.grains) {
    const { x, y } = g;
    assert.ok(x >= level.left * GRAIN && x < (level.left + level.width) * GRAIN && y >= 0);
    if (g.escaped) {
      assert.ok(y >= HEIGHT && sand.slots.some(slot => slot.open && x >= slot.left && x < slot.right));
      continue;
    }
    assert.ok(y < HEIGHT);
    const id = y * WIDTH + x;
    assert.ok(!cells.has(id));
    cells.add(id);
    assert.equal(board[SIDE * (Math.floor(y / GRAIN) - 1) + Math.floor(x / GRAIN)], '.');
  }
  assert.equal(cells.size + sand.escaped, sand.grains.length);
}

test('星砂不会重叠、斜穿绣片或从封口漏出，开放左右任一侧都能救援', () => {
  for (const path of [[[43, 36], [43, 44]], [[46, 39], [46, 45]]]) {
    const game = new Journey(fork);
    for (const [a, b] of path) {
      assert.ok(game.trySwap(translate(a), translate(b)));
      for (let t = 0; t < 120; t++) {
        game.step();
        if (t % 5 === 0) verifyGrains(fork, game.board, game.sand);
      }
    }
    assert.equal(game.outcome, 'flying');
    assert.equal(game.sand.slots.filter(s => s.open).length, 1);
    assert.ok(game.sand.escaped > 0);
  }
});

// 直接按三连规则枚举，不能只走提示选中的那条路。每条路都跑真实砂流，
// 不用图上的连通性预言哪一帧通关。遇到未出砂且不能继续的分支就失败。
function enumerate(level: Flight) {
  const terminal: Move[][] = [];
  const layouts = new Set<Board>();
  const walk = (board: Board, state: Sand, path: Move[]) => {
    layouts.add(board);
    const advice = advise(level, board);
    if (state.escaped) {
      assert.ok(advice.connected);
      assert.equal(advice.next, undefined);
      terminal.push(path);
      return;
    }
    const options = moves(board);
    assert.ok(options.length, '无砂可出且无下一手 ' + board);
    assert.equal(advice.connected, false);
    assert.equal(advice.choices.length, options.length);
    assert.ok(advice.next && options.some(m => m.after === advice.next!.after));
    assert.equal(advise(level, advice.next.after).length + 1, advice.length);
    for (const m of options) {
      assert.ok(validateBoard(m.after));
      const sand = state.copy();
      sand.setBoard(m.after);
      let filled = false;
      for (let t = 0; t < 480 && !sand.settled && !sand.escaped; t++) {
        sand.step();
        filled ||= m.cleared.some(i => sand.containsSand(i));
      }
      assert.ok(filled, '消完后没有砂进入缺口');
      assert.ok(sand.settled || sand.escaped);
      walk(m.after, sand, [...path, m]);
    }
  };
  walk(level.board, new Sand(level), []);
  return { terminal, layouts };
}

test('所有合法消除都能自然通关。共 13 条路线，无强制教学、洗牌、撤回或死局', () => {
  const stats = nursery.map(level => {
    const { terminal, layouts } = enumerate(level);
    const depths = terminal.map(path => path.length).sort();
    return [moves(level.board).length, layouts.size, depths];
  });
  assert.deepEqual(stats, [
    [4, 5, [1, 1, 1, 1]],
    [2, 6, [2, 2, 2]],
    [2, 8, [2, 2, 3, 3, 3, 3]],
  ]);
});

test('按讨论文档的 235 组快慢节奏，从第一手到最后一手逐步检查落砂与穿底', () => {
  const gaps = [18, 25, 36, 60, 90, 180, Infinity];
  const counts = nursery.map(level => {
    let trials = 0;
    function run(path: Move[], i: number, prior: Sand) {
      const last = i === path.length - 1;
      const m = path[i];
      for (const dt of last ? [Infinity] : gaps) {
        const sand = prior.copy();
        sand.setBoard(m.after);
        let filled = false, n = 0;
        while (n < Math.min(480, dt) && !sand.settled && !sand.escaped) {
          sand.step();
          n++;
          filled ||= m.cleared.some(cell => sand.containsSand(cell));
        }
        assert.ok(filled);
        if (!last) {
          assert.equal(sand.escaped, 0);
          run(path, i + 1, sand);
        } else {
          assert.ok(sand.escaped && n <= 21, '最后一次松扣后应在 0.35 秒内出砂');
          for (let k = 0; k < HZ / 2; k++) sand.step();
          assert.ok(sand.escaped >= 20, '持续出砂，排除偶然漏一粒');
          trials++;
        }
      }
    }
    for (const path of enumerate(level).terminal) run(path, 0, new Sand(level));
    return trials;
  });
  assert.deepEqual(counts, [4, 21, 210]);
});

test('每条路线从两端都能推。最早松手或长时间观察都能得到首粒出袋即胜的同一结果', () => {
  for (const level of [first, funnel, fork]) for (const path of enumerate(level).terminal) {
    for (let order = 0; order < 2 ** path.length; ++order) for (const wait of [0, 2 * HZ]) {
      let wins = 0;
      const game = new Journey(level, { cue: name => { if (name === 'flying') wins++; } });
      for (let i = 0; i < path.length; ++i) {
        const { a, b, after } = path[i], reverse = order & (1 << i);
        for (let j = 0; j < wait; ++j) game.step();
        assert.equal(game.outcome, null);
        assert.equal(game.sand.escaped, 0);
        assert.ok(game.trySwap(reverse ? b : a, reverse ? a : b, wait ? 0 : 1));
        for (let j = 0; j < HZ && game.swap; ++j) game.step();
        assert.equal(game.board, after);
        assert.equal(game.turns, i + 1);
      }
      for (let t = 0; t < HZ && !game.outcome; ++t) {
        assert.ok(!game.canUndo && !game.canSuggest && !game.playable);
        assert.equal(game.sand.escaped, 0);
        game.step();
      }
      assert.ok(game.sand.escaped > 0 && game.sand.escaped < game.sand.grains.length);
      assert.equal(game.finishAge, 0);
      assert.equal(game.outcome, 'flying');
      const swept = game.sand.escaped;
      for (let i = 0; i < HZ; i++) game.step();
      assert.ok(game.sand.escaped > swept);
      assert.equal(wins, 1);
    }
  }
});
