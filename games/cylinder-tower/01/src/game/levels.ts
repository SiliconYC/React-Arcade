import { buildCarvedRow } from './levelSchema';
import type {
  ActiveSpecialKind,
  LevelDefinition,
  TowerThemeId,
  TowerThemePalette,
} from './types';

export const TOWER_THEMES: Record<TowerThemeId, TowerThemePalette> = {
  terracotta: {
    id: 'terracotta',
    label: '陶土暖金',
    skyTop: '#1350a4',
    skyMid: '#1d67c4',
    skyBottom: '#2b7fd8',
    fogColor: '#2272ce',
    brickBase: '#cc7424',
    brickLight: '#d9812e',
    brickDark: '#b86219',
    activeBrick: '#e8963c',
    activeEmissive: '#592604',
    ghostColor: '#ffd994',
    innerCoreColor: '#5c2c0a',
    rimHighlight: '#f0a650',
    roughness: 0.56,
    metalness: 0.06,
  },
  jade: {
    id: 'jade',
    label: '青瓷釉玉',
    skyTop: '#103f5c',
    skyMid: '#1c5d7a',
    skyBottom: '#2b7b94',
    fogColor: '#236e87',
    brickBase: '#3d917a',
    brickLight: '#52ab92',
    brickDark: '#2c6e5c',
    activeBrick: '#74d1b5',
    activeEmissive: '#0e3d30',
    ghostColor: '#c9fff0',
    innerCoreColor: '#173830',
    rimHighlight: '#9cebd2',
    roughness: 0.42,
    metalness: 0.12,
  },
  travertine: {
    id: 'travertine',
    label: '砂岩白石',
    skyTop: '#1d4e89',
    skyMid: '#2c6fb3',
    skyBottom: '#438fd4',
    fogColor: '#3782c6',
    brickBase: '#c7ae84',
    brickLight: '#d9c39b',
    brickDark: '#ab9168',
    activeBrick: '#e8d3ab',
    activeEmissive: '#4d3a1c',
    ghostColor: '#fff5de',
    innerCoreColor: '#4a3d2a',
    rimHighlight: '#f5e2ba',
    roughness: 0.68,
    metalness: 0.04,
  },
  basalt: {
    id: 'basalt',
    label: '玄武熔金',
    skyTop: '#18243f',
    skyMid: '#22355a',
    skyBottom: '#314b78',
    fogColor: '#2a4069',
    brickBase: '#b8632d',
    brickLight: '#cf773c',
    brickDark: '#87441c',
    activeBrick: '#ed9248',
    activeEmissive: '#612205',
    ghostColor: '#ffd2a3',
    innerCoreColor: '#2e1a10',
    rimHighlight: '#f5a862',
    roughness: 0.5,
    metalness: 0.18,
  },
};

interface ShallowTierSpec {
  /** Disjoint carved bay specifications for this shallow tier: [startCol, baseWidth] */
  bays: Array<[number, number]>;
  /** Number of flared V-mouth rows at the top of this tier (default 2) */
  funnelRows?: number;
  /** Number of body rows below the V-mouth (total tier depth = funnelRows + bodyRows <= 6) */
  bodyRows: number;
  /** Optional 1-col progressive step on lower body rows for staircase silhouettes */
  stepDir?: -1 | 0 | 1;
  /** Optional special brick stamps keyed by row index within this tier */
  specials?: Array<{ rowIndex: number; col: number; kind: ActiveSpecialKind }>;
}

/**
 * Builds a multi-tier carved pattern where consecutive tiers occupy disjoint column ranges.
 * Because each tier sits directly on top of the solid bricks of the tier beneath it,
 * the active landing floor is ALWAYS shallow (5–6 rows below the rim) and 100% visible
 * inside the camera viewport — never a bottomless off-screen pit!
 */
function buildShallowTieredPattern(cols: number, tiers: ShallowTierSpec[]): string[] {
  const rows: string[] = [];
  for (const tier of tiers) {
    const fRows = tier.funnelRows ?? 2;
    let tierRowIdx = 0;

    // Top flared funnel rows (narrowing smoothly top-to-bottom)
    for (let f = fRows; f >= 1; f--) {
      const gaps: Array<[number, number]> = tier.bays.map(([start, w]) => [
        start - f,
        w + f * 2,
      ]);
      const stamps = tier.specials
        ?.filter((s) => s.rowIndex === tierRowIdx)
        .map((s) => [s.col, s.kind] as [number, ActiveSpecialKind]);
      rows.push(buildCarvedRow(cols, gaps, stamps));
      tierRowIdx++;
    }
    // Shallow playable body rows sitting on solid roof of next tier
    const step = tier.stepDir ?? 0;
    for (let r = 0; r < tier.bodyRows; r++) {
      const shift = step !== 0 && r >= Math.ceil(tier.bodyRows / 2) ? step : 0;
      const wShrink = shift !== 0 ? 1 : 0;
      const gaps: Array<[number, number]> = tier.bays.map(([start, w]) => [
        start + (shift > 0 ? 1 : 0),
        Math.max(3, w - wShrink),
      ]);
      const stamps = tier.specials
        ?.filter((s) => s.rowIndex === tierRowIdx)
        .map((s) => [s.col, s.kind] as [number, ActiveSpecialKind]);
      rows.push(buildCarvedRow(cols, gaps, stamps));
      tierRowIdx++;
    }
  }
  return rows;
}

/**
 * Generates Level 1-5 ("螺旋断层") with 3 spiraling shallow stepped chambers around the
 * 30-column terracotta cylinder: every chamber has a solid landing shelf only 6 rows deep,
 * and clearing one tier cleanly reveals the next spiral chamber right beside it.
 */
function createLevel1_5Pattern(cols: number): string[] {
  return buildShallowTieredPattern(cols, [
    { bays: [[-2, 4]], funnelRows: 1, bodyRows: 5, stepDir: 1 },   // cols [-3..+2], depth 6
    { bays: [[6, 4]], funnelRows: 1, bodyRows: 5, stepDir: 1 },    // cols [+5..+10], depth 6
    { bays: [[14, 4]], funnelRows: 1, bodyRows: 5, stepDir: -1 },  // cols [+13..+18], depth 6
    { bays: [[-2, 4]], funnelRows: 1, bodyRows: 5 },               // cols [-3..+2], depth 6
  ]);
}

/**
 * Built-in data-driven campaign levels.
 * Every level is verified by the automated solver & fault-tolerance simulator (`src/game/simulator.ts`)
 * for 100% mathematical solvability, high mistake-recovery rate, shallow visible drop depth (<= 7 rows),
 * and a smooth ascending difficulty curve.
 *
 * Chapter 1 (1-1..1-5) & Chapter 2 (2-1..2-3): Classic cylinder tower craft.
 * Chapter 3 (3-1..3-5, starting at Stage 9): Progressive introduction of Special Bricks (Bomb -> Laser -> Prism -> Gold -> All).
 */
export const CAMPAIGN_LEVELS: LevelDefinition[] = [
  {
    id: '1-1',
    chapter: 1,
    stageNumber: 1,
    name: '初露锋芒',
    subtitle: '浅层双段宽井 · 落点清晰可见，轻松上手',
    columns: 26,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 7,
    initialSpeed: 1,
    maxSpeed: 3,
    speedRampRows: 4,
    theme: 'terracotta',
    assistBias: 0.78,
    openingPieces: ['O', 'I', 'L3', 'T'],
    piecePool: [
      { type: 'O', weight: 3.2 },
      { type: 'I', weight: 3.0 },
      { type: 'I3', weight: 2.6 },
      { type: 'L3', weight: 2.4 },
      { type: 'I2', weight: 2.2 },
      { type: 'T', weight: 2.0 },
      { type: 'L', weight: 2.0 },
      { type: 'J', weight: 2.0 },
    ],
    // Two disjoint 6-row shallow chambers: Tier 1 sits directly on Tier 2's solid roof (max drop <= 6 rows!)
    carvedPattern: buildShallowTieredPattern(26, [
      { bays: [[-2, 4]], funnelRows: 1, bodyRows: 5 }, // cols [-3..+2]
      { bays: [[5, 4]], funnelRows: 1, bodyRows: 5 },  // cols [+4..+9]
    ]),
    foundationRows: 6,
  },
  {
    id: '1-2',
    chapter: 1,
    stageNumber: 2,
    name: '阶梯裂隙',
    subtitle: '浅阶双层错槽 · 练习旋转贴壁与暂存',
    columns: 26,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 8,
    initialSpeed: 1,
    maxSpeed: 4,
    speedRampRows: 4,
    theme: 'terracotta',
    assistBias: 0.72,
    openingPieces: ['L', 'J', 'O', 'I3'],
    piecePool: [
      { type: 'I', weight: 2.8 },
      { type: 'O', weight: 2.8 },
      { type: 'T', weight: 2.6 },
      { type: 'L', weight: 2.6 },
      { type: 'J', weight: 2.6 },
      { type: 'I3', weight: 2.2 },
      { type: 'L3', weight: 2.0 },
      { type: 'I2', weight: 1.8 },
      { type: 'S', weight: 0.8 },
      { type: 'Z', weight: 0.8 },
    ],
    carvedPattern: buildShallowTieredPattern(26, [
      { bays: [[-2, 4]], funnelRows: 1, bodyRows: 5, stepDir: 1 },  // cols [-3..+2], depth 6
      { bays: [[6, 4]], funnelRows: 1, bodyRows: 5, stepDir: -1 },  // cols [+5..+10], depth 6
    ]),
    foundationRows: 6,
  },
  {
    id: '1-3',
    chapter: 1,
    stageNumber: 3,
    name: '回廊迷阵',
    subtitle: '中柱双廊浅台 · 三段环绕清晰易控',
    columns: 28,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 10,
    initialSpeed: 2,
    maxSpeed: 5,
    speedRampRows: 4,
    theme: 'terracotta',
    assistBias: 0.66,
    openingPieces: ['I', 'O', 'T', 'L'],
    piecePool: [
      { type: 'I', weight: 2.6 },
      { type: 'O', weight: 2.4 },
      { type: 'T', weight: 2.8 },
      { type: 'L', weight: 2.6 },
      { type: 'J', weight: 2.6 },
      { type: 'I3', weight: 2.0 },
      { type: 'L3', weight: 1.8 },
      { type: 'I2', weight: 1.6 },
      { type: 'S', weight: 1.2 },
      { type: 'Z', weight: 1.2 },
    ],
    carvedPattern: [
      // Tier 1: shallow 5-row front twin-bay amphitheater (spans cols -4..+3)
      buildCarvedRow(28, [[-4, 8]]),
      buildCarvedRow(28, [[-4, 3], [1, 3]]),
      buildCarvedRow(28, [[-4, 3], [1, 3]]),
      buildCarvedRow(28, [[-4, 3], [1, 3]]),
      buildCarvedRow(28, [[-4, 3], [1, 3]]),
      // Tier 2 & Tier 3: disjoint 6-row spiral chambers (spans +5..+10 and +13..+18)
      ...buildShallowTieredPattern(28, [
        { bays: [[6, 4]], funnelRows: 1, bodyRows: 5 },
        { bays: [[14, 4]], funnelRows: 1, bodyRows: 5 },
      ]),
    ],
    foundationRows: 6,
  },
  {
    id: '1-4',
    chapter: 1,
    stageNumber: 4,
    name: '双井试炼',
    subtitle: '十字错层双井 · 转动圆塔交替填补',
    columns: 28,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 11,
    initialSpeed: 2,
    maxSpeed: 5,
    speedRampRows: 4,
    theme: 'terracotta',
    assistBias: 0.64,
    openingPieces: ['O', 'I', 'L', 'J'],
    piecePool: [
      { type: 'I', weight: 2.6 },
      { type: 'O', weight: 2.5 },
      { type: 'T', weight: 2.6 },
      { type: 'L', weight: 2.6 },
      { type: 'J', weight: 2.6 },
      { type: 'I3', weight: 2.0 },
      { type: 'L3', weight: 1.9 },
      { type: 'I2', weight: 1.7 },
      { type: 'S', weight: 1.3 },
      { type: 'Z', weight: 1.3 },
    ],
    // 3 shallow 6-row tiers rotated 90° (+7 cols) each tier -> 100% disjoint solid floors!
    carvedPattern: buildShallowTieredPattern(28, [
      { bays: [[-1, 3], [13, 3]], funnelRows: 1, bodyRows: 5 }, // cols [-2..+2] & [12..16]
      { bays: [[6, 3], [20, 3]], funnelRows: 1, bodyRows: 5 },  // cols [+5..+9] & [19..23]
      { bays: [[-1, 3], [13, 3]], funnelRows: 1, bodyRows: 5 }, // cols [-2..+2] & [12..16]
    ]),
    foundationRows: 6,
  },
  {
    id: '1-5',
    chapter: 1,
    stageNumber: 5,
    name: '螺旋断层',
    subtitle: '三层螺旋断台 · 复刻经典高塔阶梯挑战',
    columns: 30,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 12,
    initialSpeed: 3,
    maxSpeed: 6,
    speedRampRows: 4,
    theme: 'terracotta',
    assistBias: 0.56,
    openingPieces: ['L', 'T', 'I', 'O', 'J'],
    piecePool: [
      { type: 'I', weight: 2.5 },
      { type: 'O', weight: 2.3 },
      { type: 'T', weight: 2.8 },
      { type: 'L', weight: 2.6 },
      { type: 'J', weight: 2.6 },
      { type: 'I3', weight: 1.8 },
      { type: 'L3', weight: 1.7 },
      { type: 'I2', weight: 1.5 },
      { type: 'S', weight: 1.6 },
      { type: 'Z', weight: 1.6 },
    ],
    carvedPattern: createLevel1_5Pattern(30),
    foundationRows: 6,
  },
  {
    id: '2-1',
    chapter: 2,
    stageNumber: 1,
    name: '青瓷回旋',
    subtitle: '青釉塔身 · 四段螺旋浅室渐进',
    columns: 28,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 13,
    initialSpeed: 3,
    maxSpeed: 7,
    speedRampRows: 4,
    theme: 'jade',
    assistBias: 0.52,
    piecePool: [
      { type: 'I', weight: 2.5 },
      { type: 'O', weight: 2.2 },
      { type: 'T', weight: 2.8 },
      { type: 'L', weight: 2.6 },
      { type: 'J', weight: 2.6 },
      { type: 'I3', weight: 1.9 },
      { type: 'L3', weight: 1.7 },
      { type: 'I2', weight: 1.5 },
      { type: 'S', weight: 1.7 },
      { type: 'Z', weight: 1.7 },
    ],
    carvedPattern: buildShallowTieredPattern(28, [
      { bays: [[-2, 4]], funnelRows: 1, bodyRows: 5, stepDir: 1 },  // [-3..+2]
      { bays: [[6, 4]], funnelRows: 1, bodyRows: 5, stepDir: -1 },  // [+5..+10]
      { bays: [[14, 4]], funnelRows: 1, bodyRows: 5, stepDir: 1 },  // [+13..+18]
      { bays: [[-2, 4]], funnelRows: 1, bodyRows: 5 },              // [-3..+2]
    ]),
    foundationRows: 6,
  },
  {
    id: '2-2',
    chapter: 2,
    stageNumber: 2,
    name: '砂岩地堑',
    subtitle: '交错双峡浅谷 · 360° 疾速环视填补',
    columns: 30,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 13,
    initialSpeed: 4,
    maxSpeed: 8,
    speedRampRows: 4,
    theme: 'travertine',
    assistBias: 0.56,
    piecePool: [
      { type: 'I', weight: 2.5 },
      { type: 'O', weight: 2.3 },
      { type: 'T', weight: 2.7 },
      { type: 'L', weight: 2.6 },
      { type: 'J', weight: 2.6 },
      { type: 'I3', weight: 1.9 },
      { type: 'L3', weight: 1.7 },
      { type: 'I2', weight: 1.7 },
      { type: 'S', weight: 1.6 },
      { type: 'Z', weight: 1.6 },
    ],
    // 4 disjoint shallow tiers: twin-bay opening followed by 3 rotated 5-col canyons (max drop = 5 rows!)
    carvedPattern: buildShallowTieredPattern(30, [
      { bays: [[-1, 3], [14, 3]], funnelRows: 1, bodyRows: 5 }, // [-2..+2] & [13..17]
      { bays: [[6, 5]], funnelRows: 1, bodyRows: 5, stepDir: 1 }, // [+5..+11]
      { bays: [[14, 5]], funnelRows: 1, bodyRows: 5, stepDir: -1 }, // [13..19]
      { bays: [[23, 5]], funnelRows: 1, bodyRows: 5, stepDir: 1 }, // [22..28]
    ]),
    foundationRows: 6,
  },
  {
    id: '2-3',
    chapter: 2,
    stageNumber: 3,
    name: '玄武圣塔',
    subtitle: '四象环殿 · 高速经典圆塔试炼',
    columns: 32,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 16,
    initialSpeed: 6,
    maxSpeed: 10,
    speedRampRows: 4,
    theme: 'basalt',
    assistBias: 0.52,
    piecePool: [
      { type: 'I', weight: 2.5 },
      { type: 'O', weight: 2.2 },
      { type: 'T', weight: 2.8 },
      { type: 'L', weight: 2.7 },
      { type: 'J', weight: 2.7 },
      { type: 'I3', weight: 1.9 },
      { type: 'L3', weight: 1.7 },
      { type: 'I2', weight: 1.8 },
      { type: 'S', weight: 1.7 },
      { type: 'Z', weight: 1.7 },
    ],
    // 4 disjoint 6-row spiral sanctuaries encircling the 32-col basalt tower (max drop = 5 rows!)
    carvedPattern: buildShallowTieredPattern(32, [
      { bays: [[-2, 4]], funnelRows: 1, bodyRows: 5 },  // cols [-3..+2]
      { bays: [[7, 3]], funnelRows: 1, bodyRows: 5 },   // cols [+6..+10]
      { bays: [[14, 4]], funnelRows: 1, bodyRows: 5 },  // cols [+13..+18]
      { bays: [[23, 3]], funnelRows: 1, bodyRows: 5 },  // cols [+22..+26]
    ]),
    foundationRows: 6,
  },

  // =========================================================================
  // Chapter 3 · 奇石幻境 (Starts at Stage 9 -> Progressively introduces 4 Special Bricks)
  // =========================================================================
  {
    id: '3-1',
    chapter: 3,
    stageNumber: 1,
    name: '炎核爆破',
    subtitle: '引入爆破砖 (B) · 消除整圈即可炸碎周围障碍',
    columns: 28,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 16,
    initialSpeed: 6,
    maxSpeed: 10,
    speedRampRows: 4,
    theme: 'terracotta',
    assistBias: 0.50,
    openingPieces: ['O', 'I', 'T', 'L'],
    specialPieceRate: 0.36,
    specialPool: [{ kind: 'bomb', weight: 1 }],
    onboarding: {
      kind: 'bomb',
      title: '新砖块 · 爆破砖 (B)',
      badgeChar: 'B',
      summary:
        '红色焰心的「爆破砖」所在整圈被消除时，会向斜上方 5 列猛烈爆破，瞬间炸碎高出刻槽的错位杂砖并引燃连锁爆炸！',
      tip: '塔顶积砖逼近红线时，把带红焰核心的方块落入环层消掉即可一键解压。',
    },
    piecePool: [
      { type: 'I', weight: 2.5 },
      { type: 'O', weight: 2.3 },
      { type: 'T', weight: 2.7 },
      { type: 'L', weight: 2.6 },
      { type: 'J', weight: 2.6 },
      { type: 'I3', weight: 1.9 },
      { type: 'L3', weight: 1.8 },
      { type: 'I2', weight: 1.8 },
      { type: 'S', weight: 1.5 },
      { type: 'Z', weight: 1.5 },
    ],
    carvedPattern: buildShallowTieredPattern(28, [
      {
        bays: [[-2, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 1, col: -3, kind: 'bomb' },
          { rowIndex: 2, col: 2, kind: 'bomb' },
          { rowIndex: 3, col: -3, kind: 'bomb' },
        ],
      },
      {
        bays: [[6, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 1, col: 10, kind: 'bomb' },
          { rowIndex: 3, col: 5, kind: 'bomb' },
        ],
      },
      {
        bays: [[14, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 2, col: 13, kind: 'bomb' },
          { rowIndex: 3, col: 18, kind: 'bomb' },
        ],
      },
      {
        bays: [[-2, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [{ rowIndex: 2, col: 2, kind: 'bomb' }],
      },
    ]),
    foundationRows: 6,
  },
  {
    id: '3-2',
    chapter: 3,
    stageNumber: 2,
    name: '苍穹脉冲',
    subtitle: '引入纵雷砖 (X) · 垂直光束一柱穿刺清障',
    columns: 28,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 16,
    initialSpeed: 6,
    maxSpeed: 10,
    speedRampRows: 5,
    theme: 'jade',
    assistBias: 0.58,
    openingPieces: ['I', 'O', 'L', 'T'],
    specialPieceRate: 0.40,
    specialPool: [
      { kind: 'laser', weight: 3 },
      { kind: 'bomb', weight: 1 },
    ],
    onboarding: {
      kind: 'laser',
      title: '新砖块 · 纵雷脉冲砖 (X)',
      badgeChar: 'X',
      summary:
        '青蓝电核的「纵雷砖」被整圈消除时，会沿所在圆塔列直冲云霄发射高压光束，将整列垂直阻挡砖块一穿到底！',
      tip: '某列误落堆积太高时，把青蓝核心方块落在该列并完成整圈即可垂直贯穿清障。',
    },
    piecePool: [
      { type: 'I', weight: 2.5 },
      { type: 'O', weight: 2.2 },
      { type: 'T', weight: 2.7 },
      { type: 'L', weight: 2.6 },
      { type: 'J', weight: 2.6 },
      { type: 'I3', weight: 1.9 },
      { type: 'L3', weight: 1.8 },
      { type: 'I2', weight: 1.8 },
      { type: 'S', weight: 1.6 },
      { type: 'Z', weight: 1.6 },
    ],
    carvedPattern: buildShallowTieredPattern(28, [
      {
        bays: [[-1, 4], [13, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 1, col: -2, kind: 'laser' },
          { rowIndex: 2, col: 17, kind: 'laser' },
        ],
      },
      {
        bays: [[6, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 1, col: 5, kind: 'laser' },
          { rowIndex: 3, col: 10, kind: 'bomb' },
        ],
      },
      {
        bays: [[20, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 2, col: 19, kind: 'laser' },
          { rowIndex: 3, col: 24, kind: 'laser' },
        ],
      },
      {
        bays: [[-2, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [{ rowIndex: 1, col: 2, kind: 'laser' }],
      },
    ]),
    foundationRows: 6,
  },
  {
    id: '3-3',
    chapter: 3,
    stageNumber: 3,
    name: '虹光净塔',
    subtitle: '引入虹光砖 (P) · 共鸣净化塔顶最上方错位杂砖',
    columns: 30,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 20,
    initialSpeed: 7,
    maxSpeed: 11,
    speedRampRows: 4,
    theme: 'travertine',
    assistBias: 0.45,
    openingPieces: ['T', 'I', 'O', 'L'],
    specialPieceRate: 0.42,
    specialPool: [
      { kind: 'prism', weight: 3 },
      { kind: 'laser', weight: 1 },
      { kind: 'bomb', weight: 1 },
    ],
    onboarding: {
      kind: 'prism',
      title: '新砖块 · 虹光棱镜砖 (P)',
      badgeChar: 'P',
      summary:
        '紫晶光核的「虹光砖」被整圈消除时，会自动震碎塔顶高出刻槽的最上方整排错位杂砖；若塔顶干净，则额外推进 +1 行进度！',
      tip: '越接近红线越要优先消掉紫晶砖，一圈即可瞬间把塔顶压迫感清零。',
    },
    piecePool: [
      { type: 'I', weight: 2.5 },
      { type: 'O', weight: 2.2 },
      { type: 'T', weight: 2.8 },
      { type: 'L', weight: 2.6 },
      { type: 'J', weight: 2.6 },
      { type: 'I3', weight: 1.9 },
      { type: 'L3', weight: 1.7 },
      { type: 'I2', weight: 1.8 },
      { type: 'S', weight: 1.6 },
      { type: 'Z', weight: 1.6 },
    ],
    carvedPattern: buildShallowTieredPattern(30, [
      {
        bays: [[-2, 4]],
        funnelRows: 1,
        bodyRows: 5,
        stepDir: 1,
        specials: [
          { rowIndex: 1, col: -3, kind: 'prism' },
          { rowIndex: 3, col: 2, kind: 'prism' },
        ],
      },
      {
        bays: [[7, 4]],
        funnelRows: 1,
        bodyRows: 5,
        stepDir: -1,
        specials: [
          { rowIndex: 1, col: 11, kind: 'prism' },
          { rowIndex: 2, col: 6, kind: 'laser' },
        ],
      },
      {
        bays: [[15, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 2, col: 14, kind: 'prism' },
          { rowIndex: 3, col: 19, kind: 'bomb' },
        ],
      },
      {
        bays: [[23, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [{ rowIndex: 1, col: 22, kind: 'prism' }],
      },
    ]),
    foundationRows: 6,
  },
  {
    id: '3-4',
    chapter: 3,
    stageNumber: 4,
    name: '耀金圣匣',
    subtitle: '引入耀金砖 (G) · 一圈抵两圈并触发暴击得分',
    columns: 30,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 21,
    initialSpeed: 6,
    maxSpeed: 12,
    speedRampRows: 4,
    theme: 'terracotta',
    assistBias: 0.44,
    openingPieces: ['O', 'L', 'I', 'T'],
    specialPieceRate: 0.42,
    specialPool: [
      { kind: 'gold', weight: 3 },
      { kind: 'prism', weight: 1 },
      { kind: 'laser', weight: 1 },
      { kind: 'bomb', weight: 1 },
    ],
    onboarding: {
      kind: 'gold',
      title: '新砖块 · 耀金双倍砖 (G)',
      badgeChar: 'G',
      summary:
        '璀璨金核的「耀金砖」被整圈消除时，单圈即可推进 +2 行通关目标进度，同时引爆金色礼花与高额暴击加分！',
      tip: '目标行数较多时，优先消掉含耀金砖的环层可以成倍加速通关。',
    },
    piecePool: [
      { type: 'I', weight: 2.5 },
      { type: 'O', weight: 2.2 },
      { type: 'T', weight: 2.7 },
      { type: 'L', weight: 2.6 },
      { type: 'J', weight: 2.6 },
      { type: 'I3', weight: 1.9 },
      { type: 'L3', weight: 1.7 },
      { type: 'I2', weight: 1.8 },
      { type: 'S', weight: 1.7 },
      { type: 'Z', weight: 1.7 },
    ],
    carvedPattern: buildShallowTieredPattern(30, [
      {
        bays: [[-1, 3], [14, 3]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 1, col: -2, kind: 'gold' },
          { rowIndex: 2, col: 17, kind: 'gold' },
          { rowIndex: 3, col: 12, kind: 'prism' },
        ],
      },
      {
        bays: [[6, 5]],
        funnelRows: 1,
        bodyRows: 5,
        stepDir: 1,
        specials: [
          { rowIndex: 1, col: 5, kind: 'gold' },
          { rowIndex: 3, col: 11, kind: 'laser' },
        ],
      },
      {
        bays: [[14, 5]],
        funnelRows: 1,
        bodyRows: 5,
        stepDir: -1,
        specials: [
          { rowIndex: 2, col: 19, kind: 'gold' },
          { rowIndex: 3, col: 13, kind: 'bomb' },
        ],
      },
      {
        bays: [[23, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [{ rowIndex: 1, col: 22, kind: 'gold' }],
      },
    ]),
    foundationRows: 6,
  },
  {
    id: '3-5',
    chapter: 3,
    stageNumber: 5,
    name: '万象终塔',
    subtitle: '四大奇石齐聚 · 爆破、纵雷、虹光、耀金终极交响',
    columns: 32,
    visibleHeight: 20,
    overflowMargin: 4,
    targetRows: 24,
    initialSpeed: 7,
    maxSpeed: 13,
    speedRampRows: 4,
    theme: 'basalt',
    assistBias: 0.42,
    specialPieceRate: 0.48,
    specialPool: [
      { kind: 'bomb', weight: 2 },
      { kind: 'laser', weight: 2 },
      { kind: 'prism', weight: 2 },
      { kind: 'gold', weight: 2 },
    ],
    piecePool: [
      { type: 'I', weight: 2.5 },
      { type: 'O', weight: 2.2 },
      { type: 'T', weight: 2.8 },
      { type: 'L', weight: 2.7 },
      { type: 'J', weight: 2.7 },
      { type: 'I3', weight: 1.9 },
      { type: 'L3', weight: 1.7 },
      { type: 'I2', weight: 1.8 },
      { type: 'S', weight: 1.7 },
      { type: 'Z', weight: 1.7 },
    ],
    carvedPattern: buildShallowTieredPattern(32, [
      {
        bays: [[-2, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 1, col: -3, kind: 'bomb' },
          { rowIndex: 2, col: 2, kind: 'gold' },
          { rowIndex: 3, col: -3, kind: 'laser' },
        ],
      },
      {
        bays: [[6, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 1, col: 5, kind: 'prism' },
          { rowIndex: 2, col: 10, kind: 'gold' },
          { rowIndex: 3, col: 5, kind: 'bomb' },
        ],
      },
      {
        bays: [[14, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 1, col: 18, kind: 'laser' },
          { rowIndex: 2, col: 13, kind: 'prism' },
          { rowIndex: 3, col: 18, kind: 'gold' },
        ],
      },
      {
        bays: [[22, 4]],
        funnelRows: 1,
        bodyRows: 5,
        specials: [
          { rowIndex: 1, col: 21, kind: 'bomb' },
          { rowIndex: 2, col: 26, kind: 'gold' },
          { rowIndex: 3, col: 21, kind: 'prism' },
        ],
      },
    ]),
    foundationRows: 6,
  },
];

export function getCustomLevelTemplateJson(sourceLevel?: LevelDefinition): string {
  const sample = sourceLevel ?? CAMPAIGN_LEVELS[8]; // Default to 3-1 炎核爆破 or 1-5
  const template: LevelDefinition = {
    ...sample,
    id: sourceLevel ? `${sourceLevel.id}-custom` : 'custom-1',
    name: sourceLevel ? `${sourceLevel.name} · 变体` : '我的奇石塔',
    subtitle: '编辑 carvedPattern（# 普通砖，. 空槽，B/X/P/G 特殊砖）自由定制关卡',
  };
  return JSON.stringify(template, null, 2);
}
