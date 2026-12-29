import assert from 'node:assert/strict';
import { type Move } from '../src/game/board';
import { Journey } from '../src/game/flight';
import { trips, type Flight } from '../src/game/classic';
import { HZ } from '../src/game/sand';
import { branches } from '../src/game/items';
import { study } from './difficulty';

// 这项检查较慢，随 test:routes 单独运行。只使用正式输入和时钟，不回写私有状态。
// 每次从开局重放前缀，在上一股砂尚未停稳的每一帧都尝试下一手。
function submit(game: Journey, m: Move, reverse = false) {
  assert.ok(game.playable && game.canSuggest);
  assert.ok(game.trySwap(reverse ? m.b : m.a, reverse ? m.a : m.b, reverse ? 1 : 0));
  for (let t = 0; t < 2 * HZ && game.swap; t++) game.step();
  assert.equal(game.board, m.after);
  assert.ok(!game.swap);
}

function inspect(level: Flight) {
  // 风羽耗尽的交互另由 test:campaign 验证。这里借足风羽，覆盖每一条绕路的换手时点。
  const longest = study(level).longest;
  const start = () => new Journey(level, {}, Math.max(0, longest - (level.wind ?? longest)));
  let gaps = 0, wins = 0;
  function inspectPrefix(game: Journey, path: Move[]) {
    let delay = 0;
    while (delay < 9 * HZ && !game.outcome && !game.sand.settled) {
      game.step();
      delay++;
    }
    assert.equal(game.leaving, !!game.sand.escaped);
    if (game.outcome) {
      assert.ok(game.sand.escaped);
      wins++;
      return;
    }
    const options = branches(level, game.board);
    assert.ok(game.sand.settled && game.playable && options.length);
    for (const m of options) {
      function replay() {
        const g = start();
        for (const earlier of path) submit(g, earlier);
        return g;
      }
      const settled = replay();
      for (let t = 0; t < delay; t++) settled.step();
      assert.ok(settled.sand.settled);
      submit(settled, m);
      // 逆向快滑与等停稳再点两枚作对照。新缺口放砂首帧须恢复为同一份完整物理状态。
      for (let gap = 0; gap <= delay; gap++) {
        const trial = replay();
        for (let t = 0; t < gap; t++) trial.step();
        submit(trial, m, true);
        assert.equal(trial.turns, path.length + 1);
        assert.equal(trial.leaving, settled.leaving);
        assert.deepEqual(trial.sand, settled.sand, level.name + ' 间隔 ' + gap + ' 帧');
        gaps++;
      }
      inspectPrefix(settled, [...path, m]);
    }
  }
  inspectPrefix(start(), []);
  const result = { 关卡: level.name, 完整走法: wins, 换手时点与选择: gaps };
  console.log(level.name, wins, gaps);
  return result;
}

const result = trips.slice(3, 12).flatMap(t => t.legs).map(inspect);
console.table(result);
assert.deepEqual(result.map(row => row.完整走法), [12, 6, 10, 6, 31, 12, 15, 60, 92, 13, 90]);
