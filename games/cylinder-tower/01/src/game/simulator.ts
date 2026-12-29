import { CylindricalTowerEngine } from './engine';
import { getPieceCells } from './pieces';
import type { LevelDefinition, PieceType } from './types';

export type BotProfile = 'solver' | 'human_steady' | 'human_casual';

export interface SimulationConfig {
  runsPerLevel: number;
  maxPiecesPerRun: number;
  profile: BotProfile;
  /** Probability [0..1] of intentionally making a human-like misdrop (offset col or suboptimal rotation) */
  mistakeRate: number;
  /** Maximum horizontal cylinder steps the bot can perform per piece (simulates speed / reaction time pressure) */
  maxMovesPerPiece?: number;
}

export interface SingleRunResult {
  won: boolean;
  outcome: 'victory' | 'defeat' | 'timeout';
  piecesPlaced: number;
  clearedRows: number;
  targetRows: number;
  score: number;
  maxCombo: number;
  peakDangerRatio: number;
  minHeadroom: number;
  unrecoverableDeadlocks: number;
  mistakesMade: number;
  mistakesRecovered: number;
  maxDropDepth: number;
}

export interface LevelSimulationReport {
  levelId: string;
  levelName: string;
  chapter: number;
  columns: number;
  targetRows: number;
  initialSpeed: number;
  maxSpeed: number;
  profile: BotProfile;
  runs: number;
  winRate: number; // 0..1
  avgPieces: number;
  avgClearedRows: number;
  avgPeakDanger: number;
  avgMinHeadroom: number;
  avgMistakesRecoveredRate: number; // 0..1
  difficultyScore: number; // 0..100 composite index
  overhangCells: number;
  maxConsecutiveNarrowRows: number;
  maxObservedDropDepth: number;
  issues: string[];
}

interface PlacementCandidate {
  rotation: number;
  col: number;
  landingRow: number;
  stepsFromCenter: number;
  score: number;
  clears: number;
  newHoles: number;
}

/**
 * Inspects a level's initial carvedPattern statically for buried overhang cells
 * (empty cells beneath solid bricks) and narrow shaft tightness.
 */
export function analyzeLevelGeometry(level: LevelDefinition): {
  overhangCells: number;
  maxConsecutiveNarrowRows: number;
  avgGapWidth: number;
} {
  const cols = level.columns;
  const rows = level.carvedPattern;
  // Track which columns have seen a solid '#' above them (top-to-bottom)
  const roofed = new Array<boolean>(cols).fill(false);
  let overhangCells = 0;
  let consecutiveNarrow = 0;
  let maxConsecutiveNarrowRows = 0;
  let totalGapCells = 0;

  for (let r = 0; r < rows.length; r++) {
    const line = rows[r];
    let rowGaps = 0;
    for (let c = 0; c < cols; c++) {
      const ch = line[c] ?? '#';
      if (ch === '#') {
        roofed[c] = true;
      } else {
        rowGaps++;
        totalGapCells++;
        if (roofed[c]) {
          overhangCells++;
        }
      }
    }
    if (rowGaps <= 2) {
      consecutiveNarrow++;
      if (consecutiveNarrow > maxConsecutiveNarrowRows) {
        maxConsecutiveNarrowRows = consecutiveNarrow;
      }
    } else {
      consecutiveNarrow = 0;
    }
  }

  return {
    overhangCells,
    maxConsecutiveNarrowRows,
    avgGapWidth: rows.length > 0 ? totalGapCells / rows.length : 0,
  };
}

function circularDist(a: number, b: number, cols: number): number {
  const d = Math.abs(a - b) % cols;
  return Math.min(d, cols - d);
}

/**
 * Evaluates a candidate placement on the current engine grid WITHOUT mutating the engine.
 */
function evaluatePlacement(
  engine: CylindricalTowerEngine,
  type: PieceType,
  rotation: number,
  col: number,
  landingRow: number,
  stepsFromCenter: number,
): PlacementCandidate {
  const cols = engine.level.columns;
  const cells = getPieceCells(type, rotation).map((o) => ({
    col: engine.wrapCol(col + o.dc),
    row: landingRow + o.dr,
  }));

  const deathRow = engine.getDeathLineRow();
  const rimRow = engine.getCarvedRimRow();

  // Check if this placement immediately triggers death ceiling (unless it clears rows!)
  const placedMap = new Set<string>();
  const touchedRows = new Set<number>();
  let maxPlacedRow = 0;
  for (const c of cells) {
    placedMap.add(`${c.row},${c.col}`);
    touchedRows.add(c.row);
    if (c.row > maxPlacedRow) maxPlacedRow = c.row;
  }

  // Count completed rings caused by this placement
  const clearedRowSet = new Set<number>();
  for (const r of touchedRows) {
    if (r < engine.foundationRows) continue;
    let full = true;
    for (let c = 0; c < cols; c++) {
      const existing = r < engine.grid.length ? engine.grid[r][c] : 0;
      if (existing === 0 && !placedMap.has(`${r},${c}`)) {
        full = false;
        break;
      }
    }
    if (full) clearedRowSet.add(r);
  }

  const clears = clearedRowSet.size;
  let specialBonusClears = 0;
  let specialStrategicScore = 0;
  for (const r of clearedRowSet) {
    if (r < engine.specialGrid.length) {
      for (let c = 0; c < cols; c++) {
        const sk = engine.specialGrid[r][c];
        if (sk === 'gold') {
          specialBonusClears = Math.min(2, specialBonusClears + 1);
          specialStrategicScore += 42;
        } else if (sk === 'prism') {
          specialStrategicScore += 36;
        } else if (sk === 'bomb' || sk === 'laser') {
          specialStrategicScore += 28;
        }
      }
    }
  }
  const wouldWin = engine.clearedRows + clears + specialBonusClears >= engine.level.targetRows;

  // Estimate post-clear highest occupied row
  let remainingHighest = engine.getHighestOccupiedRow();
  if (maxPlacedRow > remainingHighest) remainingHighest = maxPlacedRow;
  // Rough drop adjustment from cleared rows below highest
  let clearsBelowOrAtHighest = 0;
  for (const r of clearedRowSet) {
    if (r <= remainingHighest) clearsBelowOrAtHighest++;
  }
  const postHighest = remainingHighest - clearsBelowOrAtHighest;

  // Estimate post-clear carvedRowsRemaining drop
  let carvedClears = 0;
  for (const r of clearedRowSet) {
    if (r < engine.grid.length && engine.grid[r].some((v) => v === 1)) {
      carvedClears++;
    }
  }
  const postDeathRow = deathRow - carvedClears;
  const wouldDie = !wouldWin && postHighest >= postDeathRow;

  // Count newly covered empty holes directly beneath placed cells (that aren't cleared)
  let newHoles = 0;
  let buriedDepthPenalty = 0;
  for (const cell of cells) {
    if (clearedRowSet.has(cell.row)) continue;
    for (let checkR = cell.row - 1; checkR >= Math.max(engine.foundationRows, cell.row - 3); checkR--) {
      if (clearedRowSet.has(checkR)) continue;
      const val = checkR < engine.grid.length ? engine.grid[checkR][cell.col] : 0;
      if (val === 0 && !placedMap.has(`${checkR},${cell.col}`)) {
        newHoles++;
        buriedDepthPenalty += 1 / (cell.row - checkR);
      } else {
        break;
      }
    }
  }

  // Reward filling almost-complete rows (especially carved rows near the top of the gap)
  let rowFillProgress = 0;
  for (const r of touchedRows) {
    if (clearedRowSet.has(r) || r < engine.foundationRows) continue;
    let filled = 0;
    for (let c = 0; c < cols; c++) {
      const existing = r < engine.grid.length ? engine.grid[r][c] : 0;
      if (existing > 0 || placedMap.has(`${r},${c}`)) filled++;
    }
    const emptyLeft = cols - filled;
    if (emptyLeft === 1) rowFillProgress += 5.5;
    else if (emptyLeft === 2) rowFillProgress += 3.2;
    else if (emptyLeft <= 4) rowFillProgress += 1.4;
  }

  // Reward placing bricks *inside* the carved shaft (at or below rimRow) rather than stacking above rimRow
  let aboveRimPenalty = 0;
  for (const cell of cells) {
    if (!clearedRowSet.has(cell.row) && cell.row > rimRow) {
      aboveRimPenalty += (cell.row - rimRow) * 14;
    }
  }

  // Reward solid wall contact (adjacent existing bricks) so pieces seat flush in carved channels
  let contactScore = 0;
  for (const cell of cells) {
    const leftC = engine.wrapCol(cell.col - 1);
    const rightC = engine.wrapCol(cell.col + 1);
    if (cell.row < engine.grid.length && engine.grid[cell.row][leftC] > 0) contactScore += 1.2;
    if (cell.row < engine.grid.length && engine.grid[cell.row][rightC] > 0) contactScore += 1.2;
    if (cell.row - 1 >= 0 && cell.row - 1 < engine.grid.length && engine.grid[cell.row - 1][cell.col] > 0) {
      contactScore += 1.6;
    }
  }

  let score = 0;
  if (wouldWin) score += 100000;
  if (wouldDie) score -= 50000;
  score += clears * 120 + (clears >= 2 ? clears * 40 : 0);
  score += specialStrategicScore;
  score -= newHoles * 28;
  score -= buriedDepthPenalty * 14;
  score -= aboveRimPenalty;
  score += rowFillProgress;
  score += contactScore;
  // Slightly prefer lower placements and smaller cylinder rotation
  score -= landingRow * 1.4;
  score -= stepsFromCenter * 0.12;

  return {
    rotation,
    col,
    landingRow,
    stepsFromCenter,
    score,
    clears,
    newHoles,
  };
}

/**
 * Checks if a column/rotation is reachable from spawn height by straight drop (plus optional horizontal slide).
 */
function findLandingRow(
  engine: CylindricalTowerEngine,
  type: PieceType,
  rotation: number,
  col: number,
): number | null {
  const spawnRow = engine.activePiece?.row ?? engine.getSpawnRow();
  if (!engine.canPlace(type, rotation, col, spawnRow)) return null;

  let r = spawnRow;
  while (engine.canPlace(type, rotation, col, r - 1)) {
    r--;
  }
  return r;
}

/**
 * Runs a single full simulated playthrough of a level with a deterministic seed.
 */
export function simulateSingleRun(
  level: LevelDefinition,
  config: SimulationConfig,
  seed: number,
): SingleRunResult {
  const engine = new CylindricalTowerEngine(level, { seed });
  let botRng = (seed * 7919 + 104729) >>> 0;
  const nextBotRand = () => {
    botRng = (botRng * 1664525 + 1013904223) >>> 0;
    return botRng / 4294967296;
  };

  let peakDangerRatio = 0;
  let minHeadroom = engine.getHeadroomToDeath();
  let mistakesMade = 0;
  let mistakesRecovered = 0;
  let pendingMistakeClearedBaseline: number | null = null;
  let maxDropDepth = 0;
  let piecesLoop = 0;

  while (
    engine.outcome === 'none' &&
    engine.pendingOutcome === 'none' &&
    piecesLoop < config.maxPiecesPerRun
  ) {
    const active = engine.activePiece;
    if (!active) {
      engine.step(0.04);
      continue;
    }

    const cols = level.columns;
    // Realistic human reaction budget based on fall speed + funnel depth + 0.42s lock delay
    const fallSpeed = engine.getFallRowsPerSecond();
    const fallHeight = Math.max(6, active.row - engine.getCarvedRimRow() + 3);
    const fallSeconds = fallHeight / fallSpeed + 0.42;
    const moveBudget =
      config.maxMovesPerPiece ??
      (config.profile === 'solver'
        ? cols
        : Math.max(4, Math.floor(fallSeconds * (config.profile === 'human_steady' ? 5.6 : 4.0))));

    const collectCandidates = (pieceType: PieceType): PlacementCandidate[] => {
      const list: PlacementCandidate[] = [];
      const maxRot = pieceType === 'O' || pieceType === 'DOT' ? 1 : pieceType === 'I2' ? 2 : 4;
      for (let rot = 0; rot < maxRot; rot++) {
        for (let col = 0; col < cols; col++) {
          const dist = circularDist(active.col, col, cols);
          if (dist > moveBudget) continue;

          const landingRow = findLandingRow(engine, pieceType, rot, col);
          if (landingRow === null) continue;

          list.push(evaluatePlacement(engine, pieceType, rot, col, landingRow, dist));
        }
      }
      list.sort((a, b) => b.score - a.score);
      return list;
    };

    let candidates = collectCandidates(active.type);

    // Evaluate Hold swap if available (gives realistic player/solver fault-tolerance)
    if (engine.canHold && candidates.length > 0) {
      const altType = engine.heldPiece ?? engine.nextPiece;
      if (altType !== active.type) {
        const bestCurrent = candidates[0];
        const altCandidates = collectCandidates(altType);
        const bestAlt = altCandidates[0];
        const shouldHold =
          bestAlt &&
          (config.profile === 'solver'
            ? bestAlt.score > bestCurrent.score + 6
            : (bestCurrent.newHoles > 0 || bestCurrent.score < -15) &&
              bestAlt.score > bestCurrent.score + 10);

        if (shouldHold && engine.holdActivePiece()) {
          candidates = altCandidates;
        }
      }
    }

    if (candidates.length === 0) {
      // Truly no legal drop
      engine.hardDrop();
    } else {
      let chosen = candidates[0];

      // Simulate realistic human mistake (misaligned column by ±1 or suboptimal rotation)
      if (config.mistakeRate > 0 && nextBotRand() < config.mistakeRate && candidates.length > 2) {
        // Pick a realistic non-suicidal mistake (2nd to 5th choice, or ±1 col off optimal)
        const nearMiss = candidates.find(
          (c) =>
            c !== chosen &&
            c.score > -20000 &&
            (circularDist(c.col, chosen.col, cols) === 1 || c.rotation !== chosen.rotation),
        );
        if (nearMiss) {
          chosen = nearMiss;
          mistakesMade++;
          if (pendingMistakeClearedBaseline === null) {
            pendingMistakeClearedBaseline = engine.clearedRows;
          }
        }
      }

      // Execute chosen rotation & horizontal moves through the REAL engine API
      const rotSteps = (((chosen.rotation - active.rotation) % 4) + 4) % 4;
      for (let r = 0; r < rotSteps; r++) {
        engine.rotatePiece(1);
      }

      // Compute shortest circular direction to chosen.col
      let cw = (chosen.col - engine.activePiece!.col + cols) % cols;
      let ccw = (engine.activePiece!.col - chosen.col + cols) % cols;
      if (cw <= ccw) {
        for (let i = 0; i < cw; i++) engine.moveHorizontal(1);
      } else {
        for (let i = 0; i < ccw; i++) engine.moveHorizontal(-1);
      }

      // Record exact drop depth from carved rim to landing row (ensures landing floor is never an off-screen abyss)
      const dropDepth = Math.max(0, engine.getCarvedRimRow() - chosen.landingRow);
      if (dropDepth > maxDropDepth) maxDropDepth = dropDepth;

      // Drop and settle
      engine.hardDrop();
    }

    // Step past hitstop & any pending outcome beat
    for (let s = 0; s < 4; s++) {
      engine.step(0.03);
    }

    const danger = engine.getDangerRatio();
    if (danger > peakDangerRatio) peakDangerRatio = danger;
    const headroom = engine.getHeadroomToDeath();
    if (headroom < minHeadroom) minHeadroom = headroom;

    // If a mistake was made and player subsequently cleared a ring & stayed alive, count as recovered!
    if (pendingMistakeClearedBaseline !== null && engine.clearedRows > pendingMistakeClearedBaseline) {
      mistakesRecovered++;
      pendingMistakeClearedBaseline = null;
    }

    piecesLoop++;
  }

  // Finalize any pending defeat/victory delay
  for (let i = 0; i < 20 && engine.outcome === 'none' && engine.pendingOutcome !== 'none'; i++) {
    engine.step(0.04);
  }

  const outcome: 'victory' | 'defeat' | 'timeout' =
    engine.outcome === 'victory'
      ? 'victory'
      : engine.outcome === 'defeat'
        ? 'defeat'
        : 'timeout';

  return {
    won: outcome === 'victory',
    outcome,
    piecesPlaced: engine.piecesPlaced,
    clearedRows: engine.clearedRows,
    targetRows: level.targetRows,
    score: engine.score,
    maxCombo: engine.maxCombo,
    peakDangerRatio,
    minHeadroom,
    unrecoverableDeadlocks: outcome === 'defeat' ? 1 : 0,
    mistakesMade,
    mistakesRecovered,
    maxDropDepth,
  };
}

/**
 * Simulates a level across `runsPerLevel` deterministic seeds and produces a comprehensive
 * solvability, fault-tolerance, and difficulty curve report.
 */
export function simulateLevel(
  level: LevelDefinition,
  config: SimulationConfig,
): LevelSimulationReport {
  const geo = analyzeLevelGeometry(level);
  const results: SingleRunResult[] = [];

  for (let i = 0; i < config.runsPerLevel; i++) {
    const seed = 10007 + i * 977 + level.stageNumber * 31 + level.chapter * 131;
    results.push(simulateSingleRun(level, config, seed));
  }

  const wins = results.filter((r) => r.won).length;
  const winRate = wins / Math.max(1, results.length);
  const avgPieces = results.reduce((s, r) => s + r.piecesPlaced, 0) / Math.max(1, results.length);
  const avgClearedRows =
    results.reduce((s, r) => s + r.clearedRows, 0) / Math.max(1, results.length);
  const avgPeakDanger =
    results.reduce((s, r) => s + r.peakDangerRatio, 0) / Math.max(1, results.length);
  const avgMinHeadroom =
    results.reduce((s, r) => s + r.minHeadroom, 0) / Math.max(1, results.length);

  const totalMistakes = results.reduce((s, r) => s + r.mistakesMade, 0);
  const totalRecovered = results.reduce((s, r) => s + r.mistakesRecovered, 0);
  const avgMistakesRecoveredRate = totalMistakes > 0 ? totalRecovered / totalMistakes : 1;

  const maxObservedDropDepth = results.reduce(
    (mx, r) => Math.max(mx, r.maxDropDepth),
    0,
  );

  // Composite difficulty score (0..100): blends speed pressure, target length,
  // piece volume, danger proximity, assist scarcity, and failure pressure into a smooth curve
  const assistScarcity = 1 - (level.assistBias ?? 0.45);
  const rawDifficulty =
    (1 - winRate) * 35 +
    avgPeakDanger * 14 +
    (level.initialSpeed / 6) * 24 +
    (level.targetRows / 18) * 20 +
    Math.min(1, avgPieces / 55) * 14 +
    assistScarcity * 16;
  const difficultyScore = Math.round(Math.min(100, Math.max(8, rawDifficulty)));

  const issues: string[] = [];
  if (winRate < 1 && config.profile === 'solver') {
    issues.push(`最优求解通关率仅 ${Math.round(winRate * 100)}%，存在数学不可解或高概率死局风险`);
  }
  if (winRate < 0.8 && config.profile === 'human_steady') {
    issues.push(`带失误模拟通关率偏低 (${Math.round(winRate * 100)}%)，容错空间不足`);
  }
  if (maxObservedDropDepth > 8) {
    issues.push(`最大落点深度达 ${maxObservedDropDepth} 层，可能落入视口外深坑`);
  }

  return {
    levelId: level.id,
    levelName: level.name,
    chapter: level.chapter,
    columns: level.columns,
    targetRows: level.targetRows,
    initialSpeed: level.initialSpeed,
    maxSpeed: level.maxSpeed,
    profile: config.profile,
    runs: results.length,
    winRate,
    avgPieces: Number(avgPieces.toFixed(1)),
    avgClearedRows: Number(avgClearedRows.toFixed(1)),
    avgPeakDanger: Number(avgPeakDanger.toFixed(2)),
    avgMinHeadroom: Number(avgMinHeadroom.toFixed(1)),
    avgMistakesRecoveredRate: Number(avgMistakesRecoveredRate.toFixed(2)),
    difficultyScore,
    overhangCells: geo.overhangCells,
    maxConsecutiveNarrowRows: geo.maxConsecutiveNarrowRows,
    maxObservedDropDepth,
    issues,
  };
}

export function simulateCampaign(
  levels: LevelDefinition[],
  config: SimulationConfig,
): LevelSimulationReport[] {
  return levels.map((lvl) => simulateLevel(lvl, config));
}
