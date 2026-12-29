import assert from 'node:assert/strict';
import { moves, type Board } from '../src/game/board';
import { Journey } from '../src/game/flight';
import { advise } from '../src/game/hint';
import { flights, type Flight } from '../src/game/classic';
import { HZ, Sand } from '../src/game/sand';

// 单独运行，避免每次开发测试都重复数十万次物理演算。按实际交换动画测量
// 最快拖动和点选两端的提交时间，中间每个整数物理帧都纳入检查。
function releaseTicks(progress: number) {
  const game = new Journey(flights[0]);
  assert.ok(game.trySwap(...game.level.example, progress));
  let n = 0;
  while (game.swap && n < HZ) {
    game.step();
    n++;
  }
  assert.equal(game.turns, 1);
  return n;
}

const earliest = releaseTicks(1), latest = releaseTicks(0);
const limit = 9 * HZ;

function inspect(level: Flight) {
  const routes = new Set<string>();
  let wins = 0, fill = 0, exit = 0;
  function explore(board: Board, sand: Sand, path: string, elapsed: number) {
    // 枚举全部三连交换，不能靠提示过滤掉不利选择。
    const options = moves(board).map(m => ({ ...m, final: advise(level, m.after).connected }));
    assert.ok(options.length, level.name + path + ' 出砂前已无路可走');

    // 首手前静止。首手生效的那帧已按新盘面结算，之后每手间的间隔
    // 包含这一帧。停稳后继续等待不会再改变粒子或随机数序列。
    const begin = path ? earliest : earliest - 1;
    for (let n = elapsed; n < begin; n++) sand.step();
    for (let gap = begin; gap < limit; ++gap) {
      assert.equal(sand.escaped, 0, level.name + path + ' 未开通路就已出砂');
      for (const m of options) {
        const next = sand.copy();
        next.setBoard(m.after);
        const route = path + ' ' + m.a + '↔' + m.b;
        let t = 0, entered = false;
        do {
          next.step();
          t++;
          if (!entered && m.cleared.some(i => next.containsSand(i))) {
            entered = true;
            fill = Math.max(fill, t);
          }
        } while (t < limit && !next.settled && !next.escaped && (m.final || !entered));

        assert.ok(entered, level.name + route + ' 缺口没有落砂');
        if (m.final) {
          assert.ok(next.escaped > 0, level.name + route + ' 通路已开但砂未穿底');
          routes.add(route);
          wins++;
          exit = Math.max(exit, t);
        } else {
          assert.ok(t <= earliest && !next.escaped, level.name + route + ' 还未看到落砂就能提交下一手');
          explore(m.after, next, route, t);
        }
      }
      if (sand.settled || (!path && gap === latest - 1)) return;
      sand.step();
    }
    assert.fail(level.name + path + ' 等待落砂稳定超时');
  }
  explore(level.board, new Sand(level), '', 0);
  return { 关卡: level.name, 路线: routes.size, 成功分支: wins, 最慢进砂帧数: fill, 最慢出袋帧数: exit };
}

assert.ok(earliest > 0 && earliest <= latest);
const result = flights.slice(0, 3).map(inspect);
console.table(result);
assert.deepEqual(result.map(row => row.路线), [4, 3, 6]);
