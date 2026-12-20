import test from 'node:test';
import assert from 'node:assert/strict';
import { CylindricalTowerEngine } from './engine';
import { buildCarvedRow, parseLevelJson, validateLevelData } from './levelSchema';
import { CAMPAIGN_LEVELS } from './levels';
import type { LevelDefinition } from './types';

function makeTestLevel(overrides?: Partial<LevelDefinition>): LevelDefinition {
  const cols = overrides?.columns ?? 20;
  return {
    id: 'test-1',
    chapter: 1,
    stageNumber: 1,
    name: '测试塔',
    subtitle: '单元测试',
    columns: cols,
    visibleHeight: 16,
    overflowMargin: 4,
    targetRows: 4,
    initialSpeed: 1,
    maxSpeed: 5,
    speedRampRows: 2,
    theme: 'terracotta',
    assistBias: 0,
    openingPieces: ['O', 'O', 'O', 'O'],
    piecePool: [{ type: 'O', weight: 1 }],
    carvedPattern: [
      buildCarvedRow(cols, [[0, 2]]),
      buildCarvedRow(cols, [[0, 2]]),
      buildCarvedRow(cols, [[0, 2]]),
      buildCarvedRow(cols, [[0, 2]]),
      buildCarvedRow(cols, [[0, 2]]),
      buildCarvedRow(cols, [[0, 2]]),
    ],
    foundationRows: 4,
    ...overrides,
  };
}

test('all built-in campaign levels pass schema validation', () => {
  assert.ok(CAMPAIGN_LEVELS.length >= 13);
  for (const level of CAMPAIGN_LEVELS) {
    const res = validateLevelData(level);
    assert.equal(res.valid, true, `Level ${level.id} failed: ${res.errors.join('; ')}`);
  }
  const ch3 = CAMPAIGN_LEVELS.filter((l) => l.chapter === 3);
  assert.equal(ch3.length, 5);
  assert.deepEqual(
    ch3.slice(0, 4).map((l) => l.onboarding?.kind),
    ['bomb', 'laser', 'prism', 'gold'],
  );
});

test('parseLevelJson rejects malformed or incomplete custom level JSON', () => {
  const badSyntax = parseLevelJson('{bad json');
  assert.equal(badSyntax.valid, false);
  assert.ok(badSyntax.errors.length > 0);

  const missingPattern = parseLevelJson(
    JSON.stringify({
      id: 'c-1',
      name: 'Invalid',
      columns: 20,
      targetRows: 5,
      piecePool: [{ type: 'T', weight: 1 }],
      carvedPattern: ['####', '####', '####', '####'], // no '.' gap
    }),
  );
  assert.equal(missingPattern.valid, false);
  assert.ok(missingPattern.errors.some((e) => e.includes('空槽')));
});

test('cylindrical column wrapping works seamlessly across 0 and columns-1', () => {
  const level = makeTestLevel({ columns: 20 });
  const engine = new CylindricalTowerEngine(level, { seed: 42 });

  assert.equal(engine.wrapCol(-1), 19);
  assert.equal(engine.wrapCol(20), 0);
  assert.equal(engine.wrapCol(-21), 19);

  const startCol = engine.activePiece!.col;
  const movedLeft = engine.moveHorizontal(-1);
  assert.equal(movedLeft, true);
  assert.equal(engine.activePiece!.col, engine.wrapCol(startCol - 1));
});

test('hard dropping O-piece into 2-wide carved channel clears two complete rings and increments score and speed', () => {
  let clearedEvents = 0;
  const level = makeTestLevel({
    columns: 20,
    targetRows: 4,
    speedRampRows: 2,
    initialSpeed: 1,
    openingPieces: ['O', 'O', 'O'],
  });
  const engine = new CylindricalTowerEngine(level, {
    seed: 100,
    callbacks: {
      onRowCleared: () => {
        clearedEvents++;
      },
    },
  });

  // Active O piece occupies dc 0 and +1 at col 0, matching the carved gap [0, 2]
  assert.equal(engine.activePiece?.type, 'O');
  assert.equal(engine.activePiece?.col, 0);

  engine.hardDrop();
  assert.equal(clearedEvents, 2);
  assert.equal(engine.clearedRows, 2);
  assert.equal(engine.speed, 2);
  assert.equal(engine.combo, 1);
  assert.ok(engine.score > 300);
});

test('clearing targetRows triggers victory outcome after short delay beat', () => {
  let summaryOutcome = 'none';
  const level = makeTestLevel({
    columns: 20,
    targetRows: 4,
    openingPieces: ['O', 'O', 'O'],
  });
  const engine = new CylindricalTowerEngine(level, {
    seed: 7,
    callbacks: {
      onGameOver: (summary) => {
        summaryOutcome = summary.outcome;
      },
    },
  });

  // First O clears 2 rows
  engine.hardDrop();
  assert.equal(engine.clearedRows, 2);
  assert.equal(engine.outcome, 'none');

  // Clear hitstop then drop second O to clear remaining 2 rows (total 4 >= targetRows)
  for (let i = 0; i < 4; i++) engine.step(0.03);
  engine.hardDrop();
  assert.equal(engine.clearedRows, 4);
  assert.equal(engine.pendingOutcome, 'victory');

  // Step through victory beat delay
  for (let i = 0; i < 20; i++) engine.step(0.04);
  assert.equal(engine.outcome, 'victory');
  assert.equal(summaryOutcome, 'victory');
});

test('stacking bricks up to fixed deathLineRow triggers immediate defeat without raising ceiling', () => {
  let finalOutcome = 'none';
  const level = makeTestLevel({
    columns: 20,
    overflowMargin: 3,
    targetRows: 20,
    openingPieces: ['O', 'O', 'O', 'O', 'O'],
  });
  const engine = new CylindricalTowerEngine(level, {
    seed: 9,
    callbacks: {
      onGameOver: (summary) => {
        finalOutcome = summary.outcome;
      },
    },
  });

  const initialDeathRow = engine.getDeathLineRow();
  const initialSpawnRow = engine.getSpawnRow();
  // Verify generous falling reaction headroom (>= 7 rows above carved rim)
  assert.ok(initialSpawnRow - engine.getCarvedRimRow() >= 7);

  // Move off the gap (to solid rim at col 5) and drop 1st O-piece (adds 2 rows above rim)
  engine.moveHorizontal(5);
  engine.hardDrop();
  assert.equal(engine.pendingOutcome, 'none');
  // Stacking bricks must NEVER push deathLineRow or spawnRow upward!
  assert.equal(engine.getDeathLineRow(), initialDeathRow);
  assert.equal(engine.getSpawnRow(), initialSpawnRow);
  assert.equal(engine.getHeadroomToDeath(), 1);

  // Drop 2nd O-piece -> reaches & crosses fixed deathLineRow -> immediate pending defeat!
  engine.hardDrop();
  assert.equal(engine.pendingOutcome, 'defeat');
  for (let i = 0; i < 20; i++) engine.step(0.04);
  assert.equal(engine.outcome, 'defeat');
  assert.equal(finalOutcome, 'defeat');
});

test('rotating never changes piece height and rapid taps cannot keep it hovering', () => {
  const level = makeTestLevel({
    columns: 20,
    openingPieces: ['T', 'T', 'T'],
    piecePool: [{ type: 'T', weight: 1 }],
  });
  const engine = new CylindricalTowerEngine(level, { seed: 23 });
  const piece = engine.activePiece!;
  const startRow = piece.row;

  // 每 0.05 秒点一次旋转，持续 1.5 秒：方块必须照常下落，且转向不得改变高度
  for (let i = 0; i < 90; i++) {
    engine.step(1 / 60);
    if (i % 3 === 0) {
      const rowBefore = engine.activePiece!.row;
      const visualBefore = engine.activePiece!.visualRow;
      engine.rotatePiece(1);
      assert.equal(engine.activePiece!.row, rowBefore, 'rotation must not change logical row');
      assert.ok(
        engine.activePiece!.visualRow <= visualBefore + 1e-9,
        'rotation must not snap the smooth fall position upward',
      );
    }
  }

  assert.equal(engine.activePiece, piece, 'piece should still be falling, not locked');
  assert.ok(engine.activePiece!.row <= startRow - 1, 'piece should keep falling while tapping');
});

test('rotation with wall-kick works near channel edge', () => {
  const level = makeTestLevel({
    columns: 20,
    openingPieces: ['I', 'T'],
    carvedPattern: [
      buildCarvedRow(20, [[0, 4]]),
      buildCarvedRow(20, [[0, 4]]),
      buildCarvedRow(20, [[0, 4]]),
      buildCarvedRow(20, [[0, 4]]),
    ],
  });
  const engine = new CylindricalTowerEngine(level, { seed: 11 });
  assert.equal(engine.activePiece?.type, 'I');
  const rowBefore = engine.activePiece!.row;
  const rotated = engine.rotatePiece(1);
  assert.equal(rotated, true);
  assert.equal(engine.activePiece?.rotation, 1);
  assert.equal(engine.activePiece?.row, rowBefore, 'wall-kick must keep the same height');
});

test('game survives first few seconds without player input', () => {
  const engine = new CylindricalTowerEngine(CAMPAIGN_LEVELS[0], { seed: 22 });
  for (let i = 0; i < 120; i++) {
    engine.step(0.03); // 3.6 seconds of idle gameplay
  }
  assert.equal(engine.outcome, 'none');
  assert.equal(engine.pendingOutcome, 'none');
});

test('carvedPattern special tokens B/X/P/G populate specialGrid accurately', () => {
  const level = makeTestLevel({
    columns: 20,
    carvedPattern: [
      buildCarvedRow(20, [[0, 2]], [[5, 'bomb'], [6, 'laser'], [7, 'prism'], [8, 'gold']]),
      buildCarvedRow(20, [[0, 2]]),
      buildCarvedRow(20, [[0, 2]]),
      buildCarvedRow(20, [[0, 2]]),
    ],
  });
  const engine = new CylindricalTowerEngine(level, { seed: 12 });
  const topRow = engine.getCarvedRimRow();
  assert.equal(engine.specialGrid[topRow][5], 'bomb');
  assert.equal(engine.specialGrid[topRow][6], 'laser');
  assert.equal(engine.specialGrid[topRow][7], 'prism');
  assert.equal(engine.specialGrid[topRow][8], 'gold');
  assert.equal(engine.specialGrid[topRow][9], 'normal');
});

test('bomb special brick blasts upper clutter and chains adjacent specials without breaking lower floor', () => {
  const triggered: string[] = [];
  const level = makeTestLevel({
    columns: 20,
    targetRows: 10,
    openingPieces: ['O', 'O'],
    carvedPattern: [
      buildCarvedRow(20, [[0, 2]]),
      buildCarvedRow(20, [[0, 2]]),
      buildCarvedRow(20, [[0, 2]], [[4, 'bomb']]),
      buildCarvedRow(20, [[0, 2]]),
    ],
  });
  const engine = new CylindricalTowerEngine(level, {
    seed: 13,
    callbacks: {
      onSpecialTrigger: (ev) => triggered.push(`${ev.kind}@${ev.chainDepth}`),
    },
  });

  // Stack player clutter above carvedRimRow near col 5 & col 6 (with a chained laser on col 5!)
  const clutterRow = engine.getCarvedRimRow() + 1;
  engine.grid[clutterRow][5] = 2;
  engine.specialGrid[clutterRow][5] = 'laser';
  engine.grid[clutterRow + 1][5] = 2;
  engine.grid[clutterRow][6] = 2;

  // Drop O into [0,2] to clear bottom 2 rows (including the bomb at col 4)
  engine.hardDrop();

  assert.ok(triggered.includes('bomb@0'));
  assert.ok(triggered.includes('laser@1'));
  // All clutter above rim at col 5..6 should be cleared
  assert.equal(engine.grid[clutterRow][5], 0);
  assert.equal(engine.grid[clutterRow][6], 0);
  // Solid floor below cleared rows must stay intact (100% overhang-free)
  assert.equal(engine.grid[engine.foundationRows - 1].every((v) => v === 1), true);
});

test('laser special brick pierces full vertical column upward without floor cracks', () => {
  const triggered: string[] = [];
  const level = makeTestLevel({
    columns: 20,
    targetRows: 10,
    openingPieces: ['O', 'O'],
    carvedPattern: [
      buildCarvedRow(20, [[0, 2]]),
      buildCarvedRow(20, [[0, 2]]),
      buildCarvedRow(20, [[0, 2]], [[10, 'laser']]),
      buildCarvedRow(20, [[0, 2]]),
    ],
  });
  const engine = new CylindricalTowerEngine(level, {
    seed: 14,
    callbacks: {
      onSpecialTrigger: (ev) => triggered.push(ev.kind),
    },
  });

  // Stack 3 bricks vertically on col 10 above the laser row
  const rim = engine.getCarvedRimRow();
  engine.grid[rim + 1][10] = 2;
  engine.grid[rim + 2][10] = 2;
  engine.grid[rim + 3][10] = 2;

  engine.hardDrop();
  assert.deepEqual(triggered, ['laser']);
  assert.equal(engine.grid[rim + 1][10], 0);
  assert.equal(engine.grid[rim + 2][10], 0);
  assert.equal(engine.grid[rim + 3][10], 0);
});

test('prism purifies highest cluttered row above rim, or grants +1 progress when clean', () => {
  const level = makeTestLevel({
    columns: 20,
    targetRows: 10,
    openingPieces: ['O', 'O', 'O'],
    carvedPattern: [
      buildCarvedRow(20, [[0, 2]]),
      buildCarvedRow(20, [[0, 2]], [[8, 'prism']]),
      buildCarvedRow(20, [[0, 2]], [[9, 'prism']]),
      buildCarvedRow(20, [[0, 2]]),
    ],
  });
  const engine = new CylindricalTowerEngine(level, { seed: 15 });
  const rim = engine.getCarvedRimRow();
  // Add clutter above rim
  engine.grid[rim + 1][4] = 2;
  engine.grid[rim + 1][12] = 2;

  // 1st O clears bottom 2 rows (triggering prism@rowIndex 2): purifies clutter row above rim
  engine.hardDrop();
  assert.equal(engine.grid[rim + 1][4], 0);
  assert.equal(engine.grid[rim + 1][12], 0);
  assert.equal(engine.clearedRows, 2);

  // Step hitstop & drop 2nd O (clears top 2 rows including prism@rowIndex 1 when top is clean -> +1 bonus progress!)
  for (let i = 0; i < 5; i++) engine.step(0.03);
  engine.hardDrop();
  assert.equal(engine.clearedRows, 5); // 2 + (2 + 1 bonus)
});

test('gold special brick awards +1 extra progress per clear and +280 bonus score', () => {
  const level = makeTestLevel({
    columns: 20,
    targetRows: 10,
    openingPieces: ['O', 'O'],
    carvedPattern: [
      buildCarvedRow(20, [[0, 2]]),
      buildCarvedRow(20, [[0, 2]]),
      buildCarvedRow(20, [[0, 2]], [[12, 'gold']]),
      buildCarvedRow(20, [[0, 2]]),
    ],
  });
  const engine = new CylindricalTowerEngine(level, { seed: 16 });
  engine.hardDrop();
  // 2 physical rows + 1 gold bonus = 3 progress rows
  assert.equal(engine.clearedRows, 3);
  assert.ok(engine.score >= 580);
});

test('holdActivePiece preserves specialKind and specialCellIndex across swaps', () => {
  const level = makeTestLevel({
    columns: 20,
    openingPieces: ['O', 'T', 'I'],
    specialPieceRate: 1,
    specialPool: [{ kind: 'gold', weight: 1 }],
  });
  const engine = new CylindricalTowerEngine(level, { seed: 17 });
  const firstType = engine.activePiece!.type;
  const firstSpec = engine.activePiece!.specialKind;
  const firstIdx = engine.activePiece!.specialCellIndex;
  assert.equal(firstSpec, 'gold');

  assert.equal(engine.holdActivePiece(), true);
  assert.equal(engine.heldPiece, firstType);
  assert.equal(engine.heldSpecial, firstSpec);
  assert.equal(engine.heldSpecialCellIndex, firstIdx);
});

test('快速落块有连续加速的中间帧，仅落地时计分、触发撞击和生成下一块', () => {
  const engine = new CylindricalTowerEngine(makeTestLevel(), { seed: 42 });
  const reference = new CylindricalTowerEngine(makeTestLevel(), { seed: 42 });
  const piece = engine.activePiece!;
  const start = piece.visualRow;
  const target = engine.getGhostRow();
  let impacts = 0;
  engine.setCallbacks({ onPieceLocked: () => impacts++ });
  engine.startHardDrop();
  engine.step(0.03);
  const mid = piece.visualRow;
  assert.ok(mid < start && mid > target);
  assert.equal(engine.moveHorizontal(1), false);
  assert.equal(engine.rotatePiece(), false);
  assert.equal(engine.holdActivePiece(), false);
  engine.startHardDrop();
  engine.step(0.03);
  assert.ok(mid - piece.visualRow > start - mid);
  assert.equal(impacts, 0);
  assert.equal(engine.score, 0);
  for (let i = 0; i < 10; i++) engine.step(0.02);
  reference.hardDrop();
  assert.equal(impacts, 1);
  assert.notEqual(engine.activePiece, piece);
  assert.equal(engine.score, reference.score);
  assert.deepEqual(engine.grid, reference.grid);
});

test('飞行途中重开不会把新方块砸下去', () => {
  const engine = new CylindricalTowerEngine(makeTestLevel());
  engine.startHardDrop();
  engine.step(0.04);
  engine.reset(makeTestLevel());
  for (let i = 0; i < 8; i++) engine.step(0.05);
  assert.equal(engine.piecesPlaced, 0);
  assert.ok(engine.moveHorizontal(1));
});

test('速降立即打断消圈停顿，开局首帧明显移动且 120 毫秒内落地', () => {
  for (const hz of [60, 120]) {
    const engine = new CylindricalTowerEngine(CAMPAIGN_LEVELS[0]);
    engine.hitstopTimer = 0.085;
    const piece = engine.activePiece!;
    const start = piece.visualRow;
    engine.startHardDrop();
    engine.step(1 / hz);
    assert.ok(start - piece.visualRow >= 90 / hz);
    assert.equal(engine.piecesPlaced, 0);
    for (let frame = 1; frame < Math.floor(0.12 * hz); frame++) engine.step(1 / hz);
    assert.equal(engine.piecesPlaced, 1);
  }
});

test('下滑预览不影响碰撞或计分，松手从已显示的位置继续飞行', () => {
  const engine = new CylindricalTowerEngine(CAMPAIGN_LEVELS[0]);
  const reference = new CylindricalTowerEngine(CAMPAIGN_LEVELS[0]);
  let preview = 4;
  engine.setCallbacks({ getDropPreview: () => preview });
  engine.step(1 / 60);
  reference.step(1 / 60);
  const shown = engine.getDisplayRow();
  assert.equal(shown, reference.activePiece!.visualRow - 4);
  assert.equal(engine.activePiece!.row, reference.activePiece!.row);
  assert.equal(engine.score, 0);
  preview = 0;
  engine.startHardDrop();
  assert.equal(engine.getDisplayRow(), shown);
  engine.step(1 / 60);
  assert.ok(engine.getDisplayRow() < shown);
  for (let i = 0; i < 4; i++) engine.step(1 / 60);
  reference.hardDrop();
  assert.equal(engine.piecesPlaced, 1);
  assert.equal(engine.score, reference.score);
});

test('撤回下滑后仍能转塔，预览不会锁砖或带到下一块', () => {
  const engine = new CylindricalTowerEngine(CAMPAIGN_LEVELS[0]);
  let preview = 6;
  engine.setCallbacks({ getDropPreview: () => preview });
  engine.step(0.02);
  preview = 0;
  assert.ok(engine.moveHorizontal(1));
  engine.step(0.05);
  engine.step(0.05);
  assert.equal(engine.getDisplayRow(), engine.activePiece!.visualRow);
  assert.equal(engine.piecesPlaced, 0);
  preview = 5;
  engine.step(0.02);
  assert.ok(engine.holdActivePiece());
  assert.equal(engine.getDisplayRow(), engine.activePiece!.visualRow);
});
