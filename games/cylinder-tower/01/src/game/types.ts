export type GameModeState = 'title' | 'playing' | 'paused' | 'gameover';
export type GameOutcome = 'none' | 'victory' | 'defeat';

export type PieceType =
  | 'I'
  | 'O'
  | 'T'
  | 'L'
  | 'J'
  | 'S'
  | 'Z'
  | 'I3'
  | 'L3'
  | 'I2'
  | 'DOT';

export type SpecialBrickKind = 'normal' | 'bomb' | 'laser' | 'prism' | 'gold';
export type ActiveSpecialKind = Exclude<SpecialBrickKind, 'normal'>;

export interface SpecialBrickWeight {
  kind: ActiveSpecialKind;
  weight: number;
}

export interface SpecialBrickOnboarding {
  kind: ActiveSpecialKind;
  title: string;
  badgeChar: 'B' | 'X' | 'P' | 'G';
  summary: string;
  tip: string;
}

export type TowerThemeId = 'terracotta' | 'jade' | 'basalt' | 'travertine';

export interface TowerThemePalette {
  id: TowerThemeId;
  label: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  fogColor: string;
  brickBase: string;
  brickLight: string;
  brickDark: string;
  activeBrick: string;
  activeEmissive: string;
  ghostColor: string;
  innerCoreColor: string;
  rimHighlight: string;
  roughness: number;
  metalness: number;
}

export interface PieceWeight {
  type: PieceType;
  weight: number;
}

export interface LevelDefinition {
  id: string;
  chapter: number;
  stageNumber: number;
  name: string;
  subtitle: string;
  columns: number;
  visibleHeight: number;
  overflowMargin: number;
  targetRows: number;
  initialSpeed: number;
  maxSpeed: number;
  speedRampRows: number;
  theme: TowerThemeId;
  piecePool: PieceWeight[];
  /**
   * 0 = purely weighted random, 0.5 = moderately biased toward shapes that match the front gap width
   */
  assistBias?: number;
  /**
   * Optional deterministic opening piece queue for tutorial / handcrafted openings
   */
  openingPieces?: PieceType[];
  /**
   * Probability [0..1] that a newly spawned piece carries a special brick cell
   */
  specialPieceRate?: number;
  /**
   * Weighted pool of special bricks that can appear on falling pieces
   */
  specialPool?: SpecialBrickWeight[];
  /**
   * Optional data-driven progressive onboarding card shown when entering this level
   */
  onboarding?: SpecialBrickOnboarding;
  /**
   * Authored TOP-TO-BOTTOM so ASCII art reads naturally in JSON:
   * '#' = normal solid brick
   * '.' = empty carved gap cell
   * 'B' = bomb brick (explodes 3x3 on clear)
   * 'X' = laser brick (vertical beam along column on clear)
   * 'P' = prism brick (purifies highest clutter row or +1 progress)
   * 'G' = gold brick (+2 clear progress & 2.5x score bonus)
   */
  carvedPattern: string[];
  /**
   * Solid base foundation rows underneath the carved shaft (purely visual/structural anchor)
   */
  foundationRows?: number;
}

export interface CellOffset {
  dc: number;
  dr: number;
}

export interface ActivePiece {
  type: PieceType;
  rotation: number; // 0..3
  col: number; // 0..columns-1 (column of piece pivot)
  row: number; // integer row index (0 = bottom foundation, increases upward)
  visualRow: number; // smooth float row during descent
  lockTimer: number;
  lockResets: number;
  /** Optional special brick attached to one cell of this falling piece */
  specialKind?: ActiveSpecialKind | null;
  specialCellIndex?: number;
}

export interface ClearedRowEvent {
  id: number;
  row: number;
  originCol: number;
  brickColors: number[];
  specialKinds: SpecialBrickKind[];
  combo: number;
  timestamp: number;
}

export interface SpecialEffectEvent {
  id: number;
  kind: ActiveSpecialKind;
  originCol: number;
  originRow: number;
  affectedCells: Array<{ col: number; row: number }>;
  bonusClearedRows: number;
  bonusScore: number;
  chainDepth: number;
  timestamp: number;
}

export interface LockImpactEvent {
  id: number;
  cells: Array<{ col: number; row: number; specialKind: SpecialBrickKind }>;
  isHardDrop: boolean;
  timestamp: number;
}

export interface SpecialCallout {
  id: number;
  kind: ActiveSpecialKind;
  label: string;
  detail: string;
}

export interface RunSummary {
  levelId: string;
  levelName: string;
  outcome: GameOutcome;
  score: number;
  bestScore: number;
  clearedRows: number;
  targetRows: number;
  maxCombo: number;
  finalSpeed: number;
  elapsedSec: number;
  piecesPlaced: number;
}

export interface HudSnapshot {
  levelId: string;
  levelName: string;
  chapter: number;
  stageIndex: number;
  isCustomLevel: boolean;
  speed: number;
  score: number;
  bestScore: number;
  clearedRows: number;
  targetRows: number;
  combo: number;
  maxCombo: number;
  nextPiece: PieceType;
  nextSpecial: ActiveSpecialKind | null;
  nextSpecialCellIndex: number;
  heldPiece: PieceType | null;
  heldSpecial: ActiveSpecialKind | null;
  heldSpecialCellIndex: number;
  canHold: boolean;
  dangerRatio: number; // 0..1 proximity to death ceiling
  headroomToDeath: number; // rows remaining before hitting death ceiling
  elapsedSec: number;
  remainingHeight: number;
  lastSpecialCallout: SpecialCallout | null;
}

export interface LevelValidationResult {
  valid: boolean;
  level?: LevelDefinition;
  errors: string[];
}
