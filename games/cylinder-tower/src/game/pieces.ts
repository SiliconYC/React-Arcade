import type { CellOffset, PieceType } from './types';

/**
 * Polyomino cell offsets in (dc, dr) where:
 *   dc = column delta around cylinder (+1 = right/clockwise looking from outside)
 *   dr = row delta (+1 = up, -1 = down)
 *
 * Each piece has 4 rotation states (0, 1, 2, 3 clockwise).
 */
const BASE_SHAPES: Record<PieceType, CellOffset[]> = {
  I: [
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 2, dr: 0 },
  ],
  O: [
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
    { dc: 1, dr: 1 },
  ],
  T: [
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
  ],
  L: [
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 1, dr: 1 },
  ],
  J: [
    { dc: -1, dr: 1 },
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
  ],
  S: [
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 0, dr: 1 },
    { dc: 1, dr: 1 },
  ],
  Z: [
    { dc: -1, dr: 1 },
    { dc: 0, dr: 1 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
  ],
  I3: [
    { dc: -1, dr: 0 },
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
  ],
  L3: [
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
  ],
  I2: [
    { dc: 0, dr: 0 },
    { dc: 1, dr: 0 },
  ],
  DOT: [{ dc: 0, dr: 0 }],
};

function rotateCWOnce(cells: CellOffset[], type: PieceType): CellOffset[] {
  if (type === 'O' || type === 'DOT') return cells.map((c) => ({ ...c }));
  // Rotate clockwise in (dc, dr) with +dr pointing UP: (dc, dr) -> (dr, -dc)
  return cells.map(({ dc, dr }) => ({ dc: dr, dr: -dc }));
}

const ROTATION_CACHE: Record<PieceType, CellOffset[][]> = {} as Record<PieceType, CellOffset[][]>;

(Object.keys(BASE_SHAPES) as PieceType[]).forEach((type) => {
  const states: CellOffset[][] = [];
  let current = BASE_SHAPES[type];
  for (let r = 0; r < 4; r++) {
    states.push(current);
    current = rotateCWOnce(current, type);
  }
  ROTATION_CACHE[type] = states;
});

export function getPieceCells(type: PieceType, rotation: number): CellOffset[] {
  const idx = ((rotation % 4) + 4) % 4;
  return ROTATION_CACHE[type][idx];
}

/**
 * Wall-kick offsets tried in order when rotating near carved channel walls.
 * Only horizontal shifts around the cylinder are allowed: rotation must never
 * change the piece's height, otherwise rapid taps can keep it hovering in mid-air.
 * If none of these fit, the rotation simply fails and the piece keeps falling.
 */
export const ROTATION_KICKS: CellOffset[] = [
  { dc: 0, dr: 0 },
  { dc: -1, dr: 0 },
  { dc: 1, dr: 0 },
  { dc: -2, dr: 0 },
  { dc: 2, dr: 0 },
];

export const ALL_PIECE_TYPES: PieceType[] = [
  'I',
  'O',
  'T',
  'L',
  'J',
  'S',
  'Z',
  'I3',
  'L3',
  'I2',
  'DOT',
];

export function getPieceBoundingBox(type: PieceType, rotation = 0) {
  const cells = getPieceCells(type, rotation);
  let minC = Infinity;
  let maxC = -Infinity;
  let minR = Infinity;
  let maxR = -Infinity;
  for (const c of cells) {
    if (c.dc < minC) minC = c.dc;
    if (c.dc > maxC) maxC = c.dc;
    if (c.dr < minR) minR = c.dr;
    if (c.dr > maxR) maxR = c.dr;
  }
  return {
    minC,
    maxC,
    minR,
    maxR,
    width: maxC - minC + 1,
    height: maxR - minR + 1,
  };
}
