export type FaceId = 'top' | 'left' | 'right' | 'bottom' | 'backLeft' | 'backRight';

export type CoursePackId = 'cube3' | 'corner4' | 'meridian4' | 'master5';

export type PairColorId = 'blue' | 'orange' | 'green' | 'purple' | 'gold' | 'rose' | 'teal';

export type SymbolType = 'ring' | 'diamond' | 'square' | 'orbit' | 'star' | 'triangle' | 'plus';

export interface PairColorSpec {
  id: PairColorId;
  label: string;
  labelZh: string;
  hex: string;
  lightHex: string;
  darkHex: string;
  symbol: SymbolType;
}

export const PAIR_COLORS: Record<PairColorId, PairColorSpec> = {
  blue: {
    id: 'blue',
    label: 'Cobalt',
    labelZh: '钴蓝',
    hex: '#3b6df6',
    lightHex: '#84a9ff',
    darkHex: '#2548b5',
    symbol: 'ring',
  },
  orange: {
    id: 'orange',
    label: 'Amber',
    labelZh: '琥珀',
    hex: '#f08c1a',
    lightHex: '#ffc16b',
    darkHex: '#b86208',
    symbol: 'diamond',
  },
  green: {
    id: 'green',
    label: 'Emerald',
    labelZh: '翠绿',
    hex: '#2db85c',
    lightHex: '#7be39d',
    darkHex: '#1c7d3c',
    symbol: 'square',
  },
  purple: {
    id: 'purple',
    label: 'Violet',
    labelZh: '紫罗兰',
    hex: '#9d4edd',
    lightHex: '#ce99ff',
    darkHex: '#6c29a6',
    symbol: 'orbit',
  },
  gold: {
    id: 'gold',
    label: 'Gold',
    labelZh: '鎏金',
    hex: '#e5b91a',
    lightHex: '#ffe373',
    darkHex: '#a8840a',
    symbol: 'star',
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    labelZh: '玫红',
    hex: '#ea4c6d',
    lightHex: '#ff96ab',
    darkHex: '#a82945',
    symbol: 'triangle',
  },
  teal: {
    id: 'teal',
    label: 'Cyan',
    labelZh: '青碧',
    hex: '#12b5c4',
    lightHex: '#6de6f0',
    darkHex: '#0a7a85',
    symbol: 'plus',
  },
};

export const PAIR_COLOR_IDS = Object.keys(PAIR_COLORS) as PairColorId[];

export type TileId = `${FaceId}:${number}:${number}`;

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface TileGeometryInfo {
  id: TileId;
  face: FaceId;
  row: number;
  col: number;
  center: Vec3Tuple;
  normal: Vec3Tuple;
  right: Vec3Tuple;
  down: Vec3Tuple;
  neighbors: TileId[];
}

// Ports are local to a face. R/L follow columns and D/U follow rows.
export const TRACKS = ['RL', 'DU', 'RD', 'RU', 'LD', 'LU', 'bridge'] as const;
export type Track = typeof TRACKS[number];
export type Tracks = Partial<Record<TileId, Track>>;

export interface CoursePair {
  relay?: TileId;
  color: PairColorId;
  start: TileId;
  end: TileId;
  solution: TileId[];
}

export interface CourseDataEntry {
  id: number;
  pack: CoursePackId;
  name: string;
  nameZh: string;
  gridSize: number;
  blocked: string[];
  tracks: Tracks;
  pairs: {
    color: PairColorId;
    relay?: TileId;
    solution: string[];
  }[];
}

export interface CourseDefinition {
  id: number;
  pack: CoursePackId;
  name: string;
  nameZh: string;
  gridSize: number;
  blocked: TileId[];
  tracks: Tracks;
  pairs: CoursePair[];
}

export interface CourseRecord {
  bestMoves: number;
  bestTimeSec: number;
  solvedCount: number;
}

export type InteractionTool = 'draw' | 'orbit';
export type AppScreen = 'title' | 'play';

export interface GameSnapshot {
  paths: Partial<Record<PairColorId, TileId[][]>>;
  moves: number;
}
