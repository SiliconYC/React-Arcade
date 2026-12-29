import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_LEVELS } from './levels';
import { CylindricalTowerEngine } from './engine';
import { simulateCampaign } from './simulator';

test('holdActivePiece swaps cleanly once per lock and resets after locking', () => {
  const engine = new CylindricalTowerEngine(CAMPAIGN_LEVELS[0], { seed: 42 });
  const initialType = engine.activePiece!.type;
  const initialNext = engine.nextPiece;

  assert.equal(engine.heldPiece, null);
  assert.equal(engine.canHold, true);

  const swapped = engine.holdActivePiece();
  assert.equal(swapped, true);
  assert.equal(engine.heldPiece, initialType);
  assert.equal(engine.activePiece!.type, initialNext);
  assert.equal(engine.canHold, false);

  // Cannot hold twice before locking a piece
  assert.equal(engine.holdActivePiece(), false);

  // After locking, canHold resets to true
  engine.hardDrop();
  assert.equal(engine.canHold, true);
});

test('all 13 campaign levels are 100% mathematically solvable across deterministic seeds', () => {
  const reports = simulateCampaign(CAMPAIGN_LEVELS, {
    runsPerLevel: 15,
    maxPiecesPerRun: 220,
    profile: 'solver',
    mistakeRate: 0,
  });

  for (const r of reports) {
    assert.equal(
      r.winRate,
      1,
      `Level ${r.levelId} (${r.levelName}) must be 100% solvable, got ${(r.winRate * 100).toFixed(0)}%`,
    );
    assert.ok(
      r.maxObservedDropDepth <= 7,
      `Level ${r.levelId} (${r.levelName}) drop depth must stay shallow & visible (<=7 rows), got ${r.maxObservedDropDepth}`,
    );
  }

  // Smooth ascending difficulty curve without steep cliffs (especially into 1-3)
  for (let i = 1; i < reports.length; i++) {
    const prev = reports[i - 1];
    const curr = reports[i];
    assert.ok(
      curr.difficultyScore >= prev.difficultyScore,
      `Difficulty curve should ascend smoothly: ${prev.levelId}=${prev.difficultyScore} -> ${curr.levelId}=${curr.difficultyScore}`,
    );
    assert.ok(
      curr.difficultyScore - prev.difficultyScore <= 15,
      `Difficulty jump too steep between ${prev.levelId} (${prev.difficultyScore}) and ${curr.levelId} (${curr.difficultyScore})`,
    );
  }
});

test('all 13 campaign levels maintain high fault tolerance under 15% deliberate human misdrops', () => {
  const humanReports = simulateCampaign(CAMPAIGN_LEVELS, {
    runsPerLevel: 15,
    maxPiecesPerRun: 220,
    profile: 'human_steady',
    mistakeRate: 0.15,
  });

  for (const r of humanReports) {
    assert.ok(
      r.winRate >= 0.9,
      `Level ${r.levelId} (${r.levelName}) must remain recoverable under 15% mistakes (>=90%), got ${(r.winRate * 100).toFixed(0)}%`,
    );
  }
});
