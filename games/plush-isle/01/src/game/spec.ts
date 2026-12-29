/** 编辑器坐标以绣片区左上角为 11。储砂层和框外格均不能在这里引用。 */
export type Pair = [number, number];
export type Photo = [sheet: string, slot: number, description: string];
export type Thumb = [sheet: string, slot: number];

export interface Episode {
  title: string;
  frames: Photo[];
  action: string;
  line?: string;
}

export interface Cast {
  portrait: string;
  happy: string;
  slot: number;
  mini?: number;
  fleet?: string;
  nest?: number;
  /** 航伴图集中的位置。 */
  companion?: number;
}

export interface Route {
  weir?: boolean;
  slide?: number;
  pleats?: number[];
  wheels?: [scoop: number, gate: number, height?: 'low'][];
  prepare?: boolean;
  /** 等长路线选哪一手演示。只影响提示，不限制输入。 */
  sequence?: Pair[];
}

export type Flow = 'down' | 'left' | 'right' | 'out';

/** 口袋朝向只影响绣片，星砂始终向下。出口编号从 1 起算。 */
export interface PocketSpec {
  flow: Flow;
  exits: number[];
  /** 需要收集的颜色与数量。 */
  collect?: [import('./board').Color, number];
  /** 缎带随绣片移动，直接消去或从旁边拆线。 */
  bows?: [cell: number, layers: number][];
}

export interface LegSpec {
  pocket?: PocketSpec;
  rows: string[];
  example?: Pair;
  route?: Route;
  demonstrate?: boolean;
  pins?: [position: number, item: string][];
  /** 风羽只在一次有效交换后消耗。省略时为不限手数的教学盘。 */
  wind?: number;
}

export interface TripSpec {
  id: string;
  name: string;
  passenger: string;
  crew?: string;
  nest?: number;
  entry?: string;
  outro?: string;
  bonusOutro?: string;
  forward?: string;
  sky?: string;
  thumbnail?: Thumb;
  photo: Photo;
  feature?: 'relay' | 'turns';
  keepsake?: boolean;
  legs: LegSpec[];
}

export interface ChapterSpec {
  id: string;
  title: string;
  /** 同一张航图可容纳多个短章，超出幅面会自动分页。 */
  area: number;
  /** request 只在首次教学或主动求助时演示。连续误划只提前晃动灯泡。 */
  hints?: 'idle' | 'request';
  crew?: string;
  sky?: string;
  /** 达到本章的星星目标后打开番外。 */
  threshold?: number;
  encore?: string;
  levels: TripSpec[];
}
