import { ALL_PIECE_TYPES } from './pieces';
import type {
  ActiveSpecialKind,
  LevelDefinition,
  LevelValidationResult,
  PieceType,
  SpecialBrickKind,
  SpecialBrickOnboarding,
  SpecialBrickWeight,
  TowerThemeId,
} from './types';

const VALID_THEMES: TowerThemeId[] = ['terracotta', 'jade', 'basalt', 'travertine'];
export const VALID_SPECIAL_KINDS: ActiveSpecialKind[] = ['bomb', 'laser', 'prism', 'gold'];

export const SPECIAL_TOKEN_MAP: Record<string, ActiveSpecialKind> = {
  B: 'bomb',
  X: 'laser',
  P: 'prism',
  G: 'gold',
};

export const SPECIAL_KIND_TO_TOKEN: Record<ActiveSpecialKind, 'B' | 'X' | 'P' | 'G'> = {
  bomb: 'B',
  laser: 'X',
  prism: 'P',
  gold: 'G',
};

export function tokenToSpecialKind(ch: string): SpecialBrickKind {
  return SPECIAL_TOKEN_MAP[ch] ?? 'normal';
}

/**
 * Normalizes a single ASCII pattern row to exact column count (occupancy 0/1).
 * '.' = empty space (0); '#' or special tokens ('B','X','P','G') = solid brick (1).
 */
export function parsePatternRow(rawRow: string, columns: number): number[] {
  const cleaned = rawRow.replace(/\s+/g, '');
  const result = new Array<number>(columns).fill(1);
  if (cleaned.length === 0) return result;

  if (cleaned.length >= columns) {
    for (let c = 0; c < columns; c++) {
      result[c] = cleaned[c] === '.' ? 0 : 1;
    }
    return result;
  }

  // Center shorter pattern segment around column 0 (front face) or start offset
  const padLeft = Math.floor((columns - cleaned.length) / 2);
  for (let i = 0; i < cleaned.length; i++) {
    const col = (padLeft + i) % columns;
    result[col] = cleaned[i] === '.' ? 0 : 1;
  }
  return result;
}

/**
 * Parses special brick kinds ('normal' | 'bomb' | 'laser' | 'prism' | 'gold') per column
 * from a carvedPattern row string.
 */
export function parsePatternSpecialRow(rawRow: string, columns: number): SpecialBrickKind[] {
  const cleaned = rawRow.replace(/\s+/g, '');
  const result = new Array<SpecialBrickKind>(columns).fill('normal');
  if (cleaned.length === 0) return result;

  if (cleaned.length >= columns) {
    for (let c = 0; c < columns; c++) {
      result[c] = cleaned[c] === '.' ? 'normal' : tokenToSpecialKind(cleaned[c]);
    }
    return result;
  }

  const padLeft = Math.floor((columns - cleaned.length) / 2);
  for (let i = 0; i < cleaned.length; i++) {
    const col = (padLeft + i) % columns;
    result[col] = cleaned[i] === '.' ? 'normal' : tokenToSpecialKind(cleaned[i]);
  }
  return result;
}

/**
 * Helper to programmatically author clean carved channel rows for built-in levels.
 * Each row has `columns` bricks, with gaps specified as [startCol, width] ranges (wrapping around cylinder)
 * and optional special brick stamps [col, kind].
 */
export function buildCarvedRow(
  columns: number,
  gaps: Array<[number, number]>,
  specials?: Array<[number, ActiveSpecialKind]>,
): string {
  const chars = new Array<string>(columns).fill('#');
  for (const [start, width] of gaps) {
    for (let i = 0; i < width; i++) {
      const col = (((start + i) % columns) + columns) % columns;
      chars[col] = '.';
    }
  }
  if (specials) {
    for (const [rawCol, kind] of specials) {
      const col = ((rawCol % columns) + columns) % columns;
      if (chars[col] !== '.') {
        chars[col] = SPECIAL_KIND_TO_TOKEN[kind];
      }
    }
  }
  return chars.join('');
}

/**
 * Validates any raw JSON object against the data-driven LevelDefinition schema.
 * Returns normalized level data or descriptive errors.
 */
export function validateLevelData(input: unknown): LevelValidationResult {
  const errors: string[] = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['关卡配置必须是一个合法的 JSON 对象。'] };
  }

  const obj = input as Record<string, unknown>;

  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  if (!id) errors.push('缺少有效的关卡编号 `id`（例如 "1-6" 或 "custom-1"）。');

  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : '';
  if (!name) errors.push('缺少关卡名称 `name`。');

  const columns = Number(obj.columns);
  if (!Number.isInteger(columns) || columns < 16 || columns > 36) {
    errors.push('圆柱列数 `columns` 必须是 16 到 36 之间的整数。');
  }

  const targetRows = Number(obj.targetRows);
  if (!Number.isInteger(targetRows) || targetRows < 3 || targetRows > 60) {
    errors.push('目标消除行数 `targetRows` 必须是 3 到 60 之间的整数。');
  }

  const initialSpeed = Number(obj.initialSpeed ?? 1);
  if (!Number.isInteger(initialSpeed) || initialSpeed < 1 || initialSpeed > 15) {
    errors.push('初始速度 `initialSpeed` 必须是 1 到 15 之间的整数。');
  }

  const maxSpeed = Number(obj.maxSpeed ?? Math.max(initialSpeed + 4, 8));
  if (!Number.isInteger(maxSpeed) || maxSpeed < initialSpeed || maxSpeed > 20) {
    errors.push('最高速度 `maxSpeed` 必须是大于等于初始速度且不超过 20 的整数。');
  }

  const speedRampRows = Number(obj.speedRampRows ?? 4);
  if (!Number.isInteger(speedRampRows) || speedRampRows < 1 || speedRampRows > 30) {
    errors.push('加速间隔 `speedRampRows` 必须是 1 到 30 之间的整数。');
  }

  const theme = (obj.theme ?? 'terracotta') as TowerThemeId;
  if (!VALID_THEMES.includes(theme)) {
    errors.push(`材质主题 \`theme\` 仅支持: ${VALID_THEMES.join(', ')}。`);
  }

  if (!Array.isArray(obj.carvedPattern) || obj.carvedPattern.length < 4) {
    errors.push('塔身刻槽蓝图 `carvedPattern` 必须包含至少 4 行字符串（"#" 为砖块，"." 为空槽）。');
  } else {
    let hasAtLeastOneGap = false;
    for (let i = 0; i < obj.carvedPattern.length; i++) {
      const line = obj.carvedPattern[i];
      if (typeof line !== 'string' || !/^[#.BXPG\s]+$/.test(line)) {
        errors.push(
          `carvedPattern 第 ${i + 1} 行只能包含 "#"（普通砖）、"."（空槽）或特殊砖标识 B / X / P / G。`,
        );
        break;
      }
      if (line.includes('.')) hasAtLeastOneGap = true;
    }
    if (!hasAtLeastOneGap) {
      errors.push('carvedPattern 至少需要包含一个 "." 空槽，否则没有可填补的缺口。');
    }
  }

  const piecePool: Array<{ type: PieceType; weight: number }> = [];
  if (!Array.isArray(obj.piecePool) || obj.piecePool.length === 0) {
    errors.push('方块池 `piecePool` 必须是非空数组（例如 [{ "type": "T", "weight": 2 }]）。');
  } else {
    for (const item of obj.piecePool) {
      if (!item || typeof item !== 'object') {
        errors.push('piecePool 中每一项都必须包含 `type` 和 `weight`。');
        break;
      }
      const entry = item as Record<string, unknown>;
      const pType = entry.type as PieceType;
      const weight = Number(entry.weight);
      if (!ALL_PIECE_TYPES.includes(pType)) {
        errors.push(`未知方块类型 "${String(pType)}"，支持: ${ALL_PIECE_TYPES.join(', ')}。`);
        break;
      }
      if (!Number.isFinite(weight) || weight <= 0) {
        errors.push(`方块 "${pType}" 的权重 weight 必须大于 0。`);
        break;
      }
      piecePool.push({ type: pType, weight });
    }
  }

  let openingPieces: PieceType[] | undefined;
  if (obj.openingPieces !== undefined) {
    if (!Array.isArray(obj.openingPieces)) {
      errors.push('openingPieces 若提供，必须是方块类型数组。');
    } else {
      const validOpening: PieceType[] = [];
      for (const p of obj.openingPieces) {
        if (!ALL_PIECE_TYPES.includes(p as PieceType)) {
          errors.push(`openingPieces 中包含未知方块类型 "${String(p)}"。`);
          break;
        }
        validOpening.push(p as PieceType);
      }
      openingPieces = validOpening;
    }
  }

  let specialPool: SpecialBrickWeight[] | undefined;
  if (obj.specialPool !== undefined) {
    if (!Array.isArray(obj.specialPool)) {
      errors.push('specialPool 若提供，必须是特殊砖块权重数组。');
    } else {
      const list: SpecialBrickWeight[] = [];
      for (const item of obj.specialPool) {
        if (!item || typeof item !== 'object') {
          errors.push('specialPool 中每一项都必须包含 `kind` 和 `weight`。');
          break;
        }
        const entry = item as Record<string, unknown>;
        const kind = entry.kind as ActiveSpecialKind;
        const weight = Number(entry.weight);
        if (!VALID_SPECIAL_KINDS.includes(kind)) {
          errors.push(`未知特殊砖块 "${String(kind)}"，支持: ${VALID_SPECIAL_KINDS.join(', ')}。`);
          break;
        }
        if (!Number.isFinite(weight) || weight <= 0) {
          errors.push(`特殊砖块 "${kind}" 的权重 weight 必须大于 0。`);
          break;
        }
        list.push({ kind, weight });
      }
      specialPool = list;
    }
  }

  let specialPieceRate: number | undefined;
  if (obj.specialPieceRate !== undefined) {
    const rate = Number(obj.specialPieceRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
      errors.push('specialPieceRate 必须是 0 到 1 之间的小数。');
    } else {
      specialPieceRate = rate;
    }
  }

  let onboarding: SpecialBrickOnboarding | undefined;
  if (obj.onboarding !== undefined) {
    if (!obj.onboarding || typeof obj.onboarding !== 'object') {
      errors.push('onboarding 必须是一个包含 kind、title、summary、tip 的对象。');
    } else {
      const ob = obj.onboarding as Record<string, unknown>;
      const kind = ob.kind as ActiveSpecialKind;
      if (!VALID_SPECIAL_KINDS.includes(kind)) {
        errors.push(`onboarding.kind 必须是 ${VALID_SPECIAL_KINDS.join(' / ')} 之一。`);
      } else {
        onboarding = {
          kind,
          title: typeof ob.title === 'string' && ob.title.trim() ? ob.title.trim() : `${kind}`,
          badgeChar: SPECIAL_KIND_TO_TOKEN[kind],
          summary: typeof ob.summary === 'string' ? ob.summary.trim() : '',
          tip: typeof ob.tip === 'string' ? ob.tip.trim() : '',
        };
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const level: LevelDefinition = {
    id,
    chapter: Number.isInteger(Number(obj.chapter)) ? Number(obj.chapter) : 9,
    stageNumber: Number.isInteger(Number(obj.stageNumber)) ? Number(obj.stageNumber) : 1,
    name,
    subtitle:
      typeof obj.subtitle === 'string' && obj.subtitle.trim()
        ? obj.subtitle.trim()
        : '自定义数据驱动关卡',
    columns,
    visibleHeight: Number.isInteger(Number(obj.visibleHeight))
      ? Math.max(12, Math.min(28, Number(obj.visibleHeight)))
      : 20,
    overflowMargin: Number.isInteger(Number(obj.overflowMargin))
      ? Math.max(2, Math.min(6, Number(obj.overflowMargin)))
      : 3,
    targetRows,
    initialSpeed,
    maxSpeed,
    speedRampRows,
    theme,
    piecePool,
    assistBias:
      typeof obj.assistBias === 'number'
        ? Math.max(0, Math.min(1, obj.assistBias))
        : 0.4,
    openingPieces,
    specialPieceRate,
    specialPool,
    onboarding,
    carvedPattern: (obj.carvedPattern as string[]).map((r) => r.replace(/\s+/g, '')),
    foundationRows: Number.isInteger(Number(obj.foundationRows))
      ? Math.max(2, Math.min(10, Number(obj.foundationRows)))
      : 5,
  };

  return { valid: true, level, errors: [] };
}

export function parseLevelJson(jsonText: string): LevelValidationResult {
  try {
    const parsed = JSON.parse(jsonText);
    return validateLevelData(parsed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'JSON 语法错误';
    return { valid: false, errors: [`JSON 解析失败：${msg}`] };
  }
}
