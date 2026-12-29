import { parsePatternRow, parsePatternSpecialRow } from './levelSchema';
import { getPieceCells, ROTATION_KICKS } from './pieces';
import type {
  ActivePiece,
  ActiveSpecialKind,
  ClearedRowEvent,
  GameOutcome,
  HudSnapshot,
  LevelDefinition,
  LockImpactEvent,
  PieceType,
  RunSummary,
  SpecialBrickKind,
  SpecialCallout,
  SpecialEffectEvent,
} from './types';

export interface TowerEngineCallbacks {
  getDropPreview?: () => number;
  onRowCleared?: (event: ClearedRowEvent) => void;
  onPieceLocked?: (event: LockImpactEvent) => void;
  onSpecialTrigger?: (event: SpecialEffectEvent) => void;
  onRotateTower?: (dir: number) => void;
  onRotatePiece?: () => void;
  onHold?: () => void;
  onGameOver?: (summary: RunSummary) => void;
}

const SPECIAL_CALLOUT_LABELS: Record<ActiveSpecialKind, string> = {
  bomb: '爆破清障',
  laser: '纵雷贯通',
  prism: '虹光净塔',
  gold: '耀金双倍',
};

export class CylindricalTowerEngine {
  public level: LevelDefinition;
  public stageIndex: number;
  public isCustomLevel: boolean;

  /**
   * Grid stored bottom-to-top:
   *   row 0 .. foundationRows - 1: solid base foundation (never cleared)
   *   row foundationRows .. totalRows - 1: active playable & carved rows
   * Value: 0 = empty, 1 = pre-carved level brick, 2 = player-placed brick
   */
  public grid: number[][] = [];
  /**
   * Per-cell deterministic shade variation index (0..3) so every brick keeps its tint when rows fall
   */
  public shadeGrid: number[][] = [];
  /**
   * Per-cell special brick kind ('normal' | 'bomb' | 'laser' | 'prism' | 'gold')
   */
  public specialGrid: SpecialBrickKind[][] = [];

  public foundationRows: number;
  /** Number of remaining pre-carved level rows (value 1); never increases when player stacks bricks */
  public carvedRowsRemaining = 0;
  private previewRows = 0;
  private flight: { start: number; target: number; duration: number; elapsed: number } | null = null;
  public activePiece: ActivePiece | null = null;
  public nextPiece: PieceType = 'T';
  public nextSpecial: ActiveSpecialKind | null = null;
  public nextSpecialCellIndex = 0;
  public heldPiece: PieceType | null = null;
  public heldSpecial: ActiveSpecialKind | null = null;
  public heldSpecialCellIndex = 0;
  public canHold = true;
  private recentPieceTypes: PieceType[] = [];

  /** Front-facing camera column (can be any integer; wraps modulo columns for logic) */
  public viewCol = 0;

  public score = 0;
  public bestScore = 0;
  public clearedRows = 0;
  public combo = 0;
  public maxCombo = 0;
  public speed = 1;
  public elapsedSec = 0;
  public piecesPlaced = 0;

  public outcome: GameOutcome = 'none';
  public hitstopTimer = 0;
  public defeatDelayTimer = 0;
  public pendingOutcome: GameOutcome = 'none';

  /** Flash highlight rows currently exploding (row index -> remaining flash seconds) */
  public clearingFlash: Map<number, number> = new Map();
  /** Most recent special brick trigger feedback for subtle HUD callout */
  public lastSpecialCallout: SpecialCallout | null = null;
  private specialCalloutTimer = 0;

  private openingIndex = 0;
  private rngState = 1337;
  private eventSeq = 1;
  private softDropping = false;
  private callbacks: TowerEngineCallbacks;

  constructor(
    level: LevelDefinition,
    opts?: {
      stageIndex?: number;
      isCustomLevel?: boolean;
      bestScore?: number;
      seed?: number;
      callbacks?: TowerEngineCallbacks;
    },
  ) {
    this.level = level;
    this.stageIndex = opts?.stageIndex ?? 0;
    this.isCustomLevel = opts?.isCustomLevel ?? false;
    this.bestScore = opts?.bestScore ?? 0;
    this.foundationRows = level.foundationRows ?? 6;
    this.callbacks = opts?.callbacks ?? {};
    this.rngState = (opts?.seed ?? (Date.now() & 0x7fffffff)) || 1337;

    this.reset(level, {
      stageIndex: this.stageIndex,
      isCustomLevel: this.isCustomLevel,
      bestScore: this.bestScore,
      seed: opts?.seed,
    });
  }

  public setCallbacks(callbacks: TowerEngineCallbacks): void {
    this.callbacks = callbacks;
  }

  public wrapCol(col: number): number {
    const cols = this.level.columns;
    return ((col % cols) + cols) % cols;
  }

  public reset(
    level: LevelDefinition,
    opts?: {
      stageIndex?: number;
      isCustomLevel?: boolean;
      bestScore?: number;
      seed?: number;
    },
  ): void {
    this.level = level;
    if (opts?.stageIndex !== undefined) this.stageIndex = opts.stageIndex;
    if (opts?.isCustomLevel !== undefined) this.isCustomLevel = opts.isCustomLevel;
    if (opts?.bestScore !== undefined) this.bestScore = opts.bestScore;
    if (opts?.seed !== undefined) this.rngState = opts.seed || 1337;

    this.foundationRows = level.foundationRows ?? 6;
    this.flight = null;
    this.score = 0;
    this.clearedRows = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.speed = level.initialSpeed;
    this.elapsedSec = 0;
    this.piecesPlaced = 0;
    this.outcome = 'none';
    this.pendingOutcome = 'none';
    this.defeatDelayTimer = 0;
    this.hitstopTimer = 0;
    this.openingIndex = 0;
    this.softDropping = false;
    this.viewCol = 0;
    this.heldPiece = null;
    this.heldSpecial = null;
    this.heldSpecialCellIndex = 0;
    this.canHold = true;
    this.recentPieceTypes = [];
    this.clearingFlash.clear();
    this.lastSpecialCallout = null;
    this.specialCalloutTimer = 0;

    this.buildInitialGrid();
    const initialNext = this.drawNextPieceBundle();
    this.nextPiece = initialNext.type;
    this.nextSpecial = initialNext.specialKind;
    this.nextSpecialCellIndex = initialNext.specialCellIndex;
    this.spawnNextPiece();
  }

  private nextRand(): number {
    // Deterministic LCG for unit tests and reproducible seeds
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  private buildInitialGrid(): void {
    const cols = this.level.columns;
    const carved = this.level.carvedPattern;
    this.carvedRowsRemaining = carved.length;
    const totalInitRows = this.foundationRows + carved.length + this.level.overflowMargin + 12;

    this.grid = [];
    this.shadeGrid = [];
    this.specialGrid = [];

    // Solid foundation rows at bottom (value = 1, never cleared because row < foundationRows)
    for (let r = 0; r < this.foundationRows; r++) {
      this.grid.push(new Array<number>(cols).fill(1));
      this.shadeGrid.push(
        Array.from({ length: cols }, (_, c) => (r * 7 + c * 13) % 4),
      );
      this.specialGrid.push(new Array<SpecialBrickKind>(cols).fill('normal'));
    }

    // Carved pattern is authored top-to-bottom, so reverse when pushing bottom-to-top
    for (let i = carved.length - 1; i >= 0; i--) {
      const rowData = parsePatternRow(carved[i], cols);
      const specialData = parsePatternSpecialRow(carved[i], cols);
      this.grid.push(rowData);
      this.specialGrid.push(specialData);
      const rIdx = this.grid.length - 1;
      this.shadeGrid.push(
        Array.from({ length: cols }, (_, c) => (rIdx * 5 + c * 11) % 4),
      );
    }

    // Empty headroom rows above the carved rim
    while (this.grid.length < totalInitRows) {
      this.grid.push(new Array<number>(cols).fill(0));
      this.specialGrid.push(new Array<SpecialBrickKind>(cols).fill('normal'));
      const rIdx = this.grid.length - 1;
      this.shadeGrid.push(
        Array.from({ length: cols }, (_, c) => (rIdx * 3 + c * 7) % 4),
      );
    }
  }

  /**
   * Highest row index that contains at least one solid brick.
   */
  public getHighestOccupiedRow(): number {
    for (let r = this.grid.length - 1; r >= this.foundationRows; r--) {
      if (this.grid[r].some((v) => v > 0)) {
        return r;
      }
    }
    return this.foundationRows - 1;
  }

  /**
   * Highest row index of the pre-carved tower rim (anchored to remaining carved rows,
   * NEVER pushed upward by player-stacked bricks).
   */
  public getCarvedRimRow(): number {
    return this.foundationRows + Math.max(0, this.carvedRowsRemaining - 1);
  }

  /**
   * Fixed death ceiling row index: any brick locked at row >= deathLineRow causes immediate defeat.
   * Never rises when player stacks bricks upward!
   */
  public getDeathLineRow(): number {
    const margin = Math.max(2, Math.min(5, this.level.overflowMargin));
    return this.getCarvedRimRow() + margin;
  }

  public getOverflowLimitRow(): number {
    return this.getDeathLineRow();
  }

  /**
   * Fixed generous spawn height (8 rows above carved rim / 4-5 rows above death line)
   * giving the player ample reaction time and preventing the tower from creeping upward.
   */
  public getSpawnRow(): number {
    return this.getDeathLineRow() + 5;
  }

  private ensureGridHeight(minRows: number): void {
    const cols = this.level.columns;
    while (this.grid.length < minRows) {
      this.grid.push(new Array<number>(cols).fill(0));
      this.specialGrid.push(new Array<SpecialBrickKind>(cols).fill('normal'));
      const rIdx = this.grid.length - 1;
      this.shadeGrid.push(
        Array.from({ length: cols }, (_, c) => (rIdx * 3 + c * 7) % 4),
      );
    }
  }

  /**
   * Inspects the playable active zone near the rim to detect:
   *  - narrowest exposed clearable gap width (1, 2, 3, 4+)
   *  - whether a single-cell hole is blocking a near-complete ring clear
   */
  private analyzeActiveSurface(): {
    minClearableEmpty: number;
    hasSingleExposedGap: boolean;
    hasTwoCellGap: boolean;
  } {
    const rim = this.getCarvedRimRow();
    const highest = Math.max(rim, this.getHighestOccupiedRow());
    const cols = this.level.columns;

    // Track which columns are already blocked by a solid brick above current scan row
    const blockedAbove = new Array<boolean>(cols).fill(false);
    let minClearableEmpty = 4;
    let hasSingleExposedGap = false;
    let hasTwoCellGap = false;

    const topScan = Math.min(this.grid.length - 1, highest);
    const botScan = Math.max(this.foundationRows, rim - 8);

    for (let r = topScan; r >= botScan; r--) {
      let emptyCount = 0;
      let exposedEmptyCount = 0;
      for (let c = 0; c < cols; c++) {
        if (this.grid[r][c] === 0) {
          emptyCount++;
          if (!blockedAbove[c]) exposedEmptyCount++;
        } else {
          blockedAbove[c] = true;
        }
      }

      if (emptyCount > 0 && emptyCount <= 8 && exposedEmptyCount === emptyCount) {
        if (emptyCount < minClearableEmpty) minClearableEmpty = emptyCount;
        if (emptyCount === 1) hasSingleExposedGap = true;
        if (emptyCount === 2) hasTwoCellGap = true;
      }
    }

    return { minClearableEmpty, hasSingleExposedGap, hasTwoCellGap };
  }

  private rollSpecialForPiece(type: PieceType): {
    specialKind: ActiveSpecialKind | null;
    specialCellIndex: number;
  } {
    const rate = this.level.specialPieceRate ?? 0;
    const pool = this.level.specialPool;
    if (rate <= 0 || !pool || pool.length === 0) {
      return { specialKind: null, specialCellIndex: 0 };
    }

    if (this.nextRand() >= rate) {
      return { specialKind: null, specialCellIndex: 0 };
    }

    let totalWeight = 0;
    for (const entry of pool) totalWeight += entry.weight;
    let roll = this.nextRand() * totalWeight;
    let picked = pool[pool.length - 1].kind;
    for (const entry of pool) {
      roll -= entry.weight;
      if (roll <= 0) {
        picked = entry.kind;
        break;
      }
    }

    const cellCount = getPieceCells(type, 0).length;
    const cellIdx = Math.floor(this.nextRand() * cellCount);
    return { specialKind: picked, specialCellIndex: cellIdx };
  }

  private drawNextPieceBundle(): {
    type: PieceType;
    specialKind: ActiveSpecialKind | null;
    specialCellIndex: number;
  } {
    const type = this.drawNextPieceType();
    const spec = this.rollSpecialForPiece(type);
    return { type, ...spec };
  }

  private drawNextPieceType(): PieceType {
    const opening = this.level.openingPieces;
    if (opening && this.openingIndex < opening.length) {
      const p = opening[this.openingIndex];
      this.openingIndex++;
      this.recentPieceTypes.push(p);
      if (this.recentPieceTypes.length > 4) this.recentPieceTypes.shift();
      return p;
    }

    const pool = this.level.piecePool;
    const assistBias = this.level.assistBias ?? 0.45;
    const surface = this.analyzeActiveSurface();
    const danger = this.getDangerRatio();

    // Emergency 1-cell keystone rescue: if a single-cell gap is blocking a ring clear,
    // give a fair assistBias-scaled chance of a DOT repair brick so 1 mistake never soft-locks!
    if (assistBias > 0 && surface.hasSingleExposedGap) {
      const rescueChance = Math.min(0.65, assistBias * (danger >= 0.35 ? 0.85 : 0.48));
      const lastWasDot = this.recentPieceTypes[this.recentPieceTypes.length - 1] === 'DOT';
      if (!lastWasDot && this.nextRand() < rescueChance) {
        this.recentPieceTypes.push('DOT');
        if (this.recentPieceTypes.length > 4) this.recentPieceTypes.shift();
        return 'DOT';
      }
    }

    // Also offer occasional compact rescue (I2/DOT) if player is near the death ceiling
    if (assistBias > 0 && danger >= 0.65 && this.nextRand() < assistBias * 0.42) {
      const rescue: PieceType = surface.hasSingleExposedGap ? 'DOT' : 'I2';
      this.recentPieceTypes.push(rescue);
      if (this.recentPieceTypes.length > 4) this.recentPieceTypes.shift();
      return rescue;
    }

    const lastOne = this.recentPieceTypes[this.recentPieceTypes.length - 1];
    const lastTwo = this.recentPieceTypes[this.recentPieceTypes.length - 2];

    let totalWeight = 0;
    const adjusted = pool.map((entry) => {
      let w = entry.weight;

      // Gentle anti-drought / anti-spam smoothing: avoid 3 identical pieces or S/Z streaks
      if (entry.type === lastOne && entry.type === lastTwo) {
        w *= 0.25;
      } else if (
        (entry.type === 'S' || entry.type === 'Z') &&
        (lastOne === 'S' || lastOne === 'Z')
      ) {
        w *= 0.45;
      }

      if (assistBias > 0) {
        const isCompact =
          entry.type === 'I2' ||
          entry.type === 'L3' ||
          entry.type === 'I3' ||
          entry.type === 'O' ||
          entry.type === 'DOT';
        const isJagged = entry.type === 'S' || entry.type === 'Z';

        if (surface.minClearableEmpty <= 2 || surface.hasTwoCellGap) {
          if (entry.type === 'I2' || entry.type === 'O' || entry.type === 'I' || entry.type === 'L3') {
            w *= 1 + assistBias * 1.1;
          } else if (isJagged) {
            w *= Math.max(0.25, 1 - assistBias * 0.65);
          }
        } else if (surface.minClearableEmpty === 3) {
          if (entry.type === 'I3' || entry.type === 'L3' || entry.type === 'T' || entry.type === 'L' || entry.type === 'J' || entry.type === 'I2') {
            w *= 1 + assistBias * 0.7;
          }
        } else if (surface.minClearableEmpty >= 4) {
          if (entry.type === 'I' || entry.type === 'O' || entry.type === 'T' || entry.type === 'L' || entry.type === 'J') {
            w *= 1 + assistBias * 0.45;
          }
        }

        // Extra stability boost when approaching the red ceiling
        if (danger >= 0.45) {
          if (isCompact || entry.type === 'I') {
            w *= 1 + assistBias * (0.6 + danger * 0.8);
          } else if (isJagged) {
            w *= Math.max(0.2, 1 - assistBias * 0.7);
          }
        }
      }

      totalWeight += w;
      return { type: entry.type, weight: w };
    });

    let roll = this.nextRand() * totalWeight;
    let picked = adjusted[adjusted.length - 1].type;
    for (const item of adjusted) {
      roll -= item.weight;
      if (roll <= 0) {
        picked = item.type;
        break;
      }
    }

    this.recentPieceTypes.push(picked);
    if (this.recentPieceTypes.length > 4) this.recentPieceTypes.shift();
    return picked;
  }

  /**
   * Swaps the currently falling piece with the held piece slot (once per piece lock),
   * preserving any special brick infused into the held or active piece.
   */
  public holdActivePiece(): boolean {
    if (
      this.outcome !== 'none' ||
      this.pendingOutcome !== 'none' ||
      !this.activePiece ||
      this.flight ||
      !this.canHold
    ) {
      return false;
    }

    this.previewRows = 0;
    const currentType = this.activePiece.type;
    const currentSpecial = this.activePiece.specialKind ?? null;
    const currentSpecialIdx = this.activePiece.specialCellIndex ?? 0;

    const swapType = this.heldPiece;
    const swapSpecial = this.heldSpecial;
    const swapSpecialIdx = this.heldSpecialCellIndex;

    this.heldPiece = currentType;
    this.heldSpecial = currentSpecial;
    this.heldSpecialCellIndex = currentSpecialIdx;
    this.canHold = false;

    if (swapType === null) {
      this.spawnNextPiece();
    } else {
      const spawnRow = this.getSpawnRow();
      this.ensureGridHeight(spawnRow + 6);
      const col = this.wrapCol(this.viewCol);
      if (!this.canPlace(swapType, 0, col, spawnRow)) {
        this.activePiece = null;
        this.triggerEndState('defeat');
        return false;
      }
      this.activePiece = {
        type: swapType,
        rotation: 0,
        col,
        row: spawnRow,
        visualRow: spawnRow,
        lockTimer: 0,
        lockResets: 0,
        specialKind: swapSpecial,
        specialCellIndex: swapSpecialIdx,
      };
    }

    this.callbacks.onHold?.();
    return true;
  }

  public spawnNextPiece(): boolean {
    this.previewRows = 0;
    const type = this.nextPiece;
    const specialKind = this.nextSpecial;
    const specialCellIndex = this.nextSpecialCellIndex;

    const nextBundle = this.drawNextPieceBundle();
    this.nextPiece = nextBundle.type;
    this.nextSpecial = nextBundle.specialKind;
    this.nextSpecialCellIndex = nextBundle.specialCellIndex;

    const spawnRow = this.getSpawnRow();
    this.ensureGridHeight(spawnRow + 6);

    const col = this.wrapCol(this.viewCol);
    const piece: ActivePiece = {
      type,
      rotation: 0,
      col,
      row: spawnRow,
      visualRow: spawnRow,
      lockTimer: 0,
      lockResets: 0,
      specialKind,
      specialCellIndex,
    };

    if (!this.canPlace(piece.type, piece.rotation, piece.col, piece.row)) {
      this.activePiece = null;
      this.triggerEndState('defeat');
      return false;
    }

    this.activePiece = piece;
    return true;
  }

  public canPlace(type: PieceType, rotation: number, pivotCol: number, pivotRow: number): boolean {
    const cells = getPieceCells(type, rotation);
    for (const offset of cells) {
      const c = this.wrapCol(pivotCol + offset.dc);
      const r = pivotRow + offset.dr;
      if (r < this.foundationRows) return false;
      if (r < this.grid.length && this.grid[r][c] !== 0) {
        return false;
      }
    }
    return true;
  }

  /**
   * Computes the resting row if the active piece were hard-dropped right now.
   */
  public getGhostRow(): number {
    if (!this.activePiece) return this.foundationRows;
    let testRow = this.activePiece.row;
    while (
      this.canPlace(
        this.activePiece.type,
        this.activePiece.rotation,
        this.activePiece.col,
        testRow - 1,
      )
    ) {
      testRow--;
    }
    return testRow;
  }

  public getActivePieceWorldCells(): Array<{
    col: number;
    row: number;
    specialKind: SpecialBrickKind;
  }> {
    if (!this.activePiece) return [];
    const active = this.activePiece;
    const sKind = active.specialKind ?? null;
    const sIdx = active.specialCellIndex ?? 0;
    return getPieceCells(active.type, active.rotation).map((o, idx) => ({
      col: this.wrapCol(active.col + o.dc),
      row: active.row + o.dr,
      specialKind: sKind && idx === sIdx ? sKind : 'normal',
    }));
  }

  public getGhostWorldCells(): Array<{ col: number; row: number }> {
    if (!this.activePiece) return [];
    const ghostRow = this.getGhostRow();
    return getPieceCells(this.activePiece.type, this.activePiece.rotation).map((o) => ({
      col: this.wrapCol(this.activePiece!.col + o.dc),
      row: ghostRow + o.dr,
    }));
  }

  /**
   * Rotates the cylinder relative to the falling piece by `deltaCol` (-1 or +1).
   * Pressing Right (+1) shifts the piece +1 column around the cylinder and rotates
   * the tower smoothly so the piece remains front-and-center.
   */
  public moveHorizontal(deltaCol: number): boolean {
    if (this.flight || this.outcome !== 'none' || this.pendingOutcome !== 'none' || !this.activePiece) {
      return false;
    }
    const nextCol = this.wrapCol(this.activePiece.col + deltaCol);
    if (!this.canPlace(this.activePiece.type, this.activePiece.rotation, nextCol, this.activePiece.row)) {
      return false;
    }
    this.activePiece.col = nextCol;
    this.viewCol += deltaCol;
    this.tryResetLockTimer();
    this.callbacks.onRotateTower?.(deltaCol);
    return true;
  }

  public rotatePiece(dir: 1 | -1 = 1): boolean {
    if (this.flight || this.outcome !== 'none' || this.pendingOutcome !== 'none' || !this.activePiece) {
      return false;
    }
    const nextRot = (((this.activePiece.rotation + dir) % 4) + 4) % 4;
    // 旋转只在同一高度尝试水平微调（绕塔身换列），绝不抬高或降低方块；
    // 也不回弹 visualRow，保证平滑下落不受连点影响、不会悬在空中。
    for (const kick of ROTATION_KICKS) {
      const testCol = this.wrapCol(this.activePiece.col + kick.dc);
      if (this.canPlace(this.activePiece.type, nextRot, testCol, this.activePiece.row)) {
        this.activePiece.rotation = nextRot;
        this.activePiece.col = testCol;
        if (kick.dc !== 0) {
          this.viewCol += kick.dc;
        }
        this.tryResetLockTimer();
        this.callbacks.onRotatePiece?.();
        return true;
      }
    }
    return false;
  }

  public setSoftDrop(active: boolean): void {
    this.softDropping = active;
  }

  // 只改变绘制高度，保留一半落距供松手后的飞行。转塔碰撞和计分仍按真实高度。
  public getDisplayRow(target = this.getGhostRow()): number {
    if (!this.activePiece) return target;
    const row = this.activePiece.visualRow;
    return row - Math.min(this.previewRows, Math.max(0, row - target) * 0.5);
  }

  // 玩家操作先飞到投影处，再统一结算。求解器可以直接调用同步的 hardDrop。
  public startHardDrop(): void {
    if (this.flight || this.outcome !== 'none' || this.pendingOutcome !== 'none' || !this.activePiece) return;
    const target = this.getGhostRow();
    const start = this.getDisplayRow(target);
    const fullDistance = this.activePiece.visualRow - target;
    this.previewRows = 0;
    this.activePiece.visualRow = start;
    const distance = start - target;
    if (distance <= 0) {
      this.hardDrop();
      return;
    }
    // 主动甩落打断上一次消圈的短暂停顿，短落距也保留可见的中间帧。
    this.hitstopTimer = 0;
    const fullDuration = Math.min(0.115, 0.065 + 0.003 * fullDistance);
    const duration = fullDuration * (distance / fullDistance);
    this.flight = { start, target, duration, elapsed: 0 };
  }

  public hardDrop(): number {
    if (this.flight || this.outcome !== 'none' || this.pendingOutcome !== 'none' || !this.activePiece) {
      return 0;
    }
    const targetRow = this.getGhostRow();
    const dropped = Math.max(0, this.activePiece.row - targetRow);
    this.activePiece.row = targetRow;
    this.activePiece.visualRow = targetRow;
    this.score += dropped * 2;
    this.updateBestScore();
    this.lockActivePiece(true);
    return dropped;
  }

  private tryResetLockTimer(): void {
    if (!this.activePiece) return;
    if (this.activePiece.lockTimer > 0 && this.activePiece.lockResets < 10) {
      this.activePiece.lockTimer = 0;
      this.activePiece.lockResets++;
    }
  }

  /**
   * Falling speed in rows per second derived from integer speed level (1..20).
   */
  public getFallRowsPerSecond(): number {
    const base = 1.05 + (this.speed - 1) * 0.42;
    return this.softDropping ? Math.max(base * 5.5, 11.5) : base;
  }

  public step(rawDt: number): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    if (this.outcome !== 'none') return;

    // Tick clearing flash timers
    for (const [r, t] of this.clearingFlash.entries()) {
      const next = t - dt;
      if (next <= 0) this.clearingFlash.delete(r);
      else this.clearingFlash.set(r, next);
    }

    if (this.specialCalloutTimer > 0) {
      this.specialCalloutTimer -= dt;
      if (this.specialCalloutTimer <= 0) {
        this.lastSpecialCallout = null;
      }
    }

    // Delayed defeat beat (0.45s) so player sees the final brick lock before modal
    if (this.pendingOutcome !== 'none') {
      this.defeatDelayTimer -= dt;
      if (this.defeatDelayTimer <= 0) {
        this.finalizeOutcome(this.pendingOutcome);
      }
      return;
    }

    // 按渲染帧读取最新手势，松手取消或改向时平滑撤回预览。
    if (!this.flight) {
      const preview = this.callbacks.getDropPreview?.() ?? 0;
      this.previewRows = Math.max(preview, this.previewRows - dt * 70);
    }

    // Hitstop freeze for tactile weight on ring clears
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.elapsedSec += dt;

    if (!this.activePiece) return;

    if (this.flight) {
      const flight = this.flight;
      flight.elapsed += dt;
      const t = Math.min(1, flight.elapsed / flight.duration);
      // 保留甩出的初速度，随后匀加速。逻辑行留到落地再更新，按原距离计分。
      this.activePiece.visualRow = flight.start + (flight.target - flight.start) * t * (0.85 + 0.15 * t);
      if (t === 1) {
        this.flight = null;
        this.hardDrop();
      }
      return;
    }

    const fallRate = this.getFallRowsPerSecond();
    const canFall = this.canPlace(
      this.activePiece.type,
      this.activePiece.rotation,
      this.activePiece.col,
      this.activePiece.row - 1,
    );

    if (canFall) {
      this.activePiece.lockTimer = 0;
      this.activePiece.visualRow -= fallRate * dt;
      while (
        this.activePiece.visualRow <= this.activePiece.row - 1 &&
        this.canPlace(
          this.activePiece.type,
          this.activePiece.rotation,
          this.activePiece.col,
          this.activePiece.row - 1,
        )
      ) {
        this.activePiece.row--;
        if (this.softDropping) {
          this.score += 1;
          this.updateBestScore();
        }
      }
      // Clamp visualRow cleanly if landed on floor/brick
      if (
        !this.canPlace(
          this.activePiece.type,
          this.activePiece.rotation,
          this.activePiece.col,
          this.activePiece.row - 1,
        )
      ) {
        this.activePiece.visualRow = this.activePiece.row;
      }
    } else {
      this.activePiece.visualRow = this.activePiece.row;
      this.activePiece.lockTimer += dt * (this.softDropping ? 2.6 : 1);
      if (this.activePiece.lockTimer >= 0.42) {
        this.lockActivePiece(false);
      }
    }
  }

  private lockActivePiece(isHardDrop: boolean): void {
    if (!this.activePiece) return;
    const cells = this.getActivePieceWorldCells();
    const originCol = this.activePiece.col;

    this.ensureGridHeight(
      Math.max(...cells.map((c) => c.row)) + 8,
    );

    for (const cell of cells) {
      this.grid[cell.row][cell.col] = 2;
      this.shadeGrid[cell.row][cell.col] = (cell.row + cell.col) % 4;
      this.specialGrid[cell.row][cell.col] = cell.specialKind;
    }

    this.piecesPlaced++;
    this.callbacks.onPieceLocked?.({
      id: this.eventSeq++,
      cells,
      isHardDrop,
      timestamp: this.elapsedSec,
    });

    const clearedCount = this.resolveCompletedRings(originCol);

    if (clearedCount > 0) {
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      const basePoints = [0, 120, 300, 550, 900][Math.min(clearedCount, 4)] ?? clearedCount * 250;
      const comboMultiplier = 1 + (this.combo - 1) * 0.35;
      this.score += Math.round(basePoints * comboMultiplier);
      this.updateBestScore();

      // Update speed ramp
      const speedBonus = Math.floor(this.clearedRows / this.level.speedRampRows);
      this.speed = Math.min(this.level.maxSpeed, this.level.initialSpeed + speedBonus);

      // Brief tactile hitstop on ring clear
      this.hitstopTimer = Math.min(0.085, 0.035 + clearedCount * 0.015);
    } else {
      this.combo = 0;
    }

    // Check victory condition first (clearing the final row wins even near top)
    if (this.clearedRows >= this.level.targetRows) {
      this.activePiece = null;
      this.triggerEndState('victory');
      return;
    }

    // Strict death ceiling check: any occupied brick reaching or exceeding deathLineRow triggers defeat!
    const deathRow = this.getDeathLineRow();
    const highestOccupied = this.getHighestOccupiedRow();
    if (highestOccupied >= deathRow) {
      this.activePiece = null;
      this.triggerEndState('defeat');
      return;
    }

    this.canHold = true;
    this.spawnNextPiece();
  }

  /**
   * Detects and removes every completed horizontal ring above foundationRows,
   * then resolves all triggered special brick mechanics (Bomb, Laser, Prism, Gold)
   * including chain detonations!
   */
  public resolveCompletedRings(originCol: number): number {
    const cols = this.level.columns;
    const completedRows: number[] = [];

    for (let r = this.foundationRows; r < this.grid.length; r++) {
      let isFull = true;
      for (let c = 0; c < cols; c++) {
        if (this.grid[r][c] === 0) {
          isFull = false;
          break;
        }
      }
      if (isFull) {
        completedRows.push(r);
      }
    }

    if (completedRows.length === 0) return 0;

    const completedRowSet = new Set<number>(completedRows);

    interface PendingSpecial {
      kind: ActiveSpecialKind;
      col: number;
      row: number;
      chainDepth: number;
    }
    const specialQueue: PendingSpecial[] = [];

    // Emit clear events and collect special triggers before splicing
    completedRows.forEach((rowIdx, idx) => {
      this.clearedRows++;
      const colors = [...this.shadeGrid[rowIdx]];
      const specialKinds = [...this.specialGrid[rowIdx]];
      this.clearingFlash.set(rowIdx, 0.14);

      for (let c = 0; c < cols; c++) {
        const sk = specialKinds[c];
        if (sk !== 'normal') {
          specialQueue.push({ kind: sk, col: c, row: rowIdx, chainDepth: 0 });
        }
      }

      this.callbacks.onRowCleared?.({
        id: this.eventSeq++,
        row: rowIdx,
        originCol,
        brickColors: colors,
        specialKinds,
        combo: this.combo + 1 + idx,
        timestamp: this.elapsedSec,
      });
    });

    // Execute special brick effects (before splicing so row indices align with current grid)
    let goldCountInClear = 0;
    const processedCoords = new Set<string>();

    while (specialQueue.length > 0) {
      const item = specialQueue.shift()!;
      const coordKey = `${item.row},${item.col},${item.kind}`;
      if (processedCoords.has(coordKey)) continue;
      processedCoords.add(coordKey);

      const affectedCells: Array<{ col: number; row: number }> = [];
      let bonusClearedRows = 0;
      let bonusScore = 0;
      let detailText = '';

      if (item.kind === 'bomb') {
        // Radial 5-column shockwave blasting clutter above carvedRimRow + 3-column upward plume (zero downward floor holes, zero overhangs!)
        const rimRow = this.getCarvedRimRow();
        const highest = this.getHighestOccupiedRow();
        const clearedCoords = new Set<string>();

        // 1) Wide 5-col blast for any stacked bricks above the carved rim (relieves danger ceiling immediately)
        for (let nr = Math.max(this.foundationRows, rimRow + 1); nr <= highest; nr++) {
          if (completedRowSet.has(nr)) continue;
          for (let dc = -2; dc <= 2; dc++) {
            const nc = this.wrapCol(item.col + dc);
            if (this.grid[nr][nc] > 0) {
              const key = `${nr},${nc}`;
              if (clearedCoords.has(key)) continue;
              clearedCoords.add(key);
              const hitKind = this.specialGrid[nr][nc];
              this.grid[nr][nc] = 0;
              this.specialGrid[nr][nc] = 'normal';
              affectedCells.push({ col: nc, row: nr });
              if (hitKind !== 'normal' && item.chainDepth < 4) {
                specialQueue.push({
                  kind: hitKind,
                  col: nc,
                  row: nr,
                  chainDepth: item.chainDepth + 1,
                });
              }
            }
          }
        }

        // 2) Core 3-col upward plume above item.row (clears player misdrops & overhangs cleanly to open sky)
        for (let nr = item.row + 1; nr <= highest; nr++) {
          if (completedRowSet.has(nr)) continue;
          for (let dc = -1; dc <= 1; dc++) {
            const nc = this.wrapCol(item.col + dc);
            if (this.grid[nr][nc] === 2) {
              const key = `${nr},${nc}`;
              if (clearedCoords.has(key)) continue;
              clearedCoords.add(key);
              const hitKind = this.specialGrid[nr][nc];
              this.grid[nr][nc] = 0;
              this.specialGrid[nr][nc] = 'normal';
              affectedCells.push({ col: nc, row: nr });
              if (hitKind !== 'normal' && item.chainDepth < 4) {
                specialQueue.push({
                  kind: hitKind,
                  col: nc,
                  row: nr,
                  chainDepth: item.chainDepth + 1,
                });
              }
            }
          }
        }

        // 3) If tower was spotless (no clutter hit), shockwave shakes loose 1 extra bonus score & visual blast ring
        if (affectedCells.length === 0) {
          for (let dc = -2; dc <= 2; dc++) {
            affectedCells.push({ col: this.wrapCol(item.col + dc), row: item.row });
          }
          bonusScore = 220 + item.chainDepth * 100;
          detailText = '零失误冲击 +220';
        } else {
          bonusScore = 160 + affectedCells.length * 30 + item.chainDepth * 100;
          detailText = `炸毁 ${affectedCells.length} 格杂砖`;
        }
      } else if (item.kind === 'laser') {
        // Vertical skyward pulse beam along column item.col (clears entire vertical stack from item.row + 1 upward, zero floor cracks!)
        const highest = this.getHighestOccupiedRow();
        for (let nr = item.row + 1; nr <= highest; nr++) {
          if (completedRowSet.has(nr)) continue;
          if (this.grid[nr][item.col] > 0) {
            const hitKind = this.specialGrid[nr][item.col];
            this.grid[nr][item.col] = 0;
            this.specialGrid[nr][item.col] = 'normal';
            affectedCells.push({ col: item.col, row: nr });
            if (hitKind !== 'normal' && item.chainDepth < 4) {
              specialQueue.push({
                kind: hitKind,
                col: item.col,
                row: nr,
                chainDepth: item.chainDepth + 1,
              });
            }
          }
        }
        if (affectedCells.length >= 2) {
          bonusScore = 180 + affectedCells.length * 35;
          detailText = `光束穿刺 ${affectedCells.length} 格`;
        } else {
          // Clean column: piercing laser surges upward & converts energy into +240 bonus
          for (let rOff = 0; rOff <= 3; rOff++) {
            affectedCells.push({ col: item.col, row: item.row + rOff });
          }
          bonusScore = 240;
          detailText = '贯通冲击 +240';
        }
      } else if (item.kind === 'prism') {
        // Purifies highest cluttered row strictly above carvedRimRow, or awards +1 bonus progress if tower is clean
        const rimRow = this.getCarvedRimRow();
        let topClutterRow = -1;
        for (let r = this.grid.length - 1; r > rimRow; r--) {
          if (completedRowSet.has(r)) continue;
          if (this.grid[r].some((v) => v > 0)) {
            topClutterRow = r;
            break;
          }
        }
        if (topClutterRow > rimRow) {
          for (let c = 0; c < cols; c++) {
            if (this.grid[topClutterRow][c] > 0) {
              this.grid[topClutterRow][c] = 0;
              this.specialGrid[topClutterRow][c] = 'normal';
              affectedCells.push({ col: c, row: topClutterRow });
            }
          }
          bonusScore = 220;
          detailText = `净化顶层 ${affectedCells.length} 格`;
        } else {
          bonusClearedRows = 1;
          bonusScore = 240;
          for (let c = 0; c < cols; c += 2) {
            affectedCells.push({ col: c, row: item.row });
          }
          detailText = '进度 +1 行';
        }
      } else if (item.kind === 'gold') {
        // Gold brick awards +1 extra row progress (capped at 2 per ring clear) + 280 score
        if (goldCountInClear < 2) {
          bonusClearedRows = 1;
          goldCountInClear++;
        }
        bonusScore = 280;
        for (let c = 0; c < cols; c += 2) {
          affectedCells.push({ col: c, row: item.row });
        }
        detailText = bonusClearedRows > 0 ? '进度 +1 · +280分' : '+280分';
      }

      if (bonusClearedRows > 0) {
        this.clearedRows += bonusClearedRows;
      }
      if (bonusScore > 0) {
        this.score += bonusScore;
        this.updateBestScore();
      }

      this.lastSpecialCallout = {
        id: this.eventSeq,
        kind: item.kind,
        label: SPECIAL_CALLOUT_LABELS[item.kind],
        detail: detailText,
      };
      this.specialCalloutTimer = 2.4;

      this.callbacks.onSpecialTrigger?.({
        id: this.eventSeq++,
        kind: item.kind,
        originCol: item.col,
        originRow: item.row,
        affectedCells,
        bonusClearedRows,
        bonusScore,
        chainDepth: item.chainDepth,
        timestamp: this.elapsedSec,
      });
    }

    // Remove completed rows from highest to lowest and decrement remaining carved rows if a carved row was cleared
    for (let i = completedRows.length - 1; i >= 0; i--) {
      const r = completedRows[i];
      const wasCarvedRow = this.grid[r].some((v) => v === 1);
      if (wasCarvedRow && this.carvedRowsRemaining > 0) {
        this.carvedRowsRemaining--;
      }
      this.grid.splice(r, 1);
      this.shadeGrid.splice(r, 1);
      this.specialGrid.splice(r, 1);
    }

    // Replenish headroom rows on top
    const minHeight = this.getSpawnRow() + 6;
    this.ensureGridHeight(minHeight);

    return completedRows.length;
  }

  private triggerEndState(outcome: GameOutcome): void {
    this.pendingOutcome = outcome;
    this.defeatDelayTimer = outcome === 'victory' ? 0.55 : 0.45;
  }

  private finalizeOutcome(outcome: GameOutcome): void {
    this.outcome = outcome;
    this.pendingOutcome = 'none';
    this.updateBestScore();
    this.callbacks.onGameOver?.(this.getRunSummary());
  }

  private updateBestScore(): void {
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }
  }

  public getDangerRatio(): number {
    const rim = this.getCarvedRimRow();
    const highest = this.getHighestOccupiedRow();
    const deathRow = this.getDeathLineRow();
    if (highest <= rim) return 0;
    const span = Math.max(1, deathRow - rim);
    return Math.min(1, Math.max(0, (highest - rim) / span));
  }

  public getHeadroomToDeath(): number {
    return Math.max(0, this.getDeathLineRow() - this.getHighestOccupiedRow());
  }

  public getRunSummary(): RunSummary {
    return {
      levelId: this.level.id,
      levelName: this.level.name,
      outcome: this.outcome === 'none' ? this.pendingOutcome : this.outcome,
      score: this.score,
      bestScore: this.bestScore,
      clearedRows: this.clearedRows,
      targetRows: this.level.targetRows,
      maxCombo: this.maxCombo,
      finalSpeed: this.speed,
      elapsedSec: this.elapsedSec,
      piecesPlaced: this.piecesPlaced,
    };
  }

  public getHudSnapshot(): HudSnapshot {
    return {
      levelId: this.level.id,
      levelName: this.level.name,
      chapter: this.level.chapter,
      stageIndex: this.stageIndex,
      isCustomLevel: this.isCustomLevel,
      speed: this.speed,
      score: this.score,
      bestScore: this.bestScore,
      clearedRows: this.clearedRows,
      targetRows: this.level.targetRows,
      combo: this.combo,
      maxCombo: this.maxCombo,
      nextPiece: this.nextPiece,
      nextSpecial: this.nextSpecial,
      nextSpecialCellIndex: this.nextSpecialCellIndex,
      heldPiece: this.heldPiece,
      heldSpecial: this.heldSpecial,
      heldSpecialCellIndex: this.heldSpecialCellIndex,
      canHold: this.canHold && !this.flight,
      dangerRatio: this.getDangerRatio(),
      headroomToDeath: this.getHeadroomToDeath(),
      elapsedSec: this.elapsedSec,
      remainingHeight: Math.max(0, this.getHighestOccupiedRow() - this.foundationRows + 1),
      lastSpecialCallout: this.lastSpecialCallout,
    };
  }
}
