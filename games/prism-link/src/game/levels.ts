import { canStep, isPairLinked } from './rules';
import coursesPayload from './courses.json';
import { getCubeTopology } from './cubeTopology';
import {
  CourseDataEntry,
  CourseDefinition,
  CoursePackId,
  CoursePair,
  PAIR_COLORS,
  PairColorId,
  TileId,
  TRACKS,
  GameSnapshot,
} from './types';

export interface CoursePackMeta {
  id: CoursePackId;
  label: string;
  labelZh: string;
  gridSize: number;
}

export const COURSE_PACKS: CoursePackMeta[] = [
  { id: 'cube3', label: 'Cube 3×3', labelZh: '初识六面', gridSize: 3 },
  { id: 'corner4', label: 'Corner 4×4', labelZh: '晶体中继', gridSize: 4 },
  { id: 'meridian4', label: 'Meridian 4×4', labelZh: '轨道与桥', gridSize: 4 },
  { id: 'master5', label: 'Master 5×5', labelZh: '棱镜大师', gridSize: 5 },
];

export function getPackMeta(pack: CoursePackId): CoursePackMeta {
  return COURSE_PACKS.find((p) => p.id === pack) ?? COURSE_PACKS[0];
}

/**
 * Pure data-driven course loader and strict 6-face topology validator.
 * Accepts raw JSON course entries and guarantees every tile, 90-degree edge step,
 * endpoint pair, and blocker placement is valid before exposing to the engine.
 */
export function loadAndValidateCourses(entries: CourseDataEntry[]): CourseDefinition[] {
  return entries.map((raw) => {
    if (!raw.pairs.length || raw.gridSize !== getPackMeta(raw.pack).gridSize) {
      throw Error(`Course ${raw.id}: invalid board`);
    }
    const topo = getCubeTopology(raw.gridSize);
    const blocked = raw.blocked as TileId[];
    const blockedSet = new Set<TileId>();

    for (const b of blocked) {
      if (!topo.tiles.has(b)) {
        throw new Error(`Course ${raw.id} (${raw.name}): invalid blocker tile ${b}`);
      }
      blockedSet.add(b);
    }

    const tracks = raw.tracks;
    const fixed = new Set(blockedSet);
    for (const [id, track] of Object.entries(tracks)) {
      if (!topo.tiles.has(id as TileId) || fixed.has(id as TileId) || !TRACKS.includes(track!)) {
        throw Error(`Course ${raw.id}: invalid track ${id}`);
      }
      const tile = topo.tiles.get(id as TileId)!;
      if (track === 'bridge' && tile.neighbors.some(n => topo.tiles.get(n)!.face !== tile.face)) {
        throw Error(`Course ${raw.id}: bridge needs an interior tile`);
      }
      fixed.add(id as TileId);
    }
    const colors = new Set<PairColorId>();
    const pairs: CoursePair[] = raw.pairs.map(({ color, relay, solution: data }) => {
      if (!PAIR_COLORS[color] || colors.has(color) || data.length < 2) {
        throw Error(`Course ${raw.id}: invalid pair ${color}`);
      }
      colors.add(color);
      const solution = data as TileId[];
      const start = solution[0], end = solution.at(-1)!;
      for (const id of relay === undefined ? [start, end] : [start, relay, end]) {
        if (!topo.tiles.has(id) || fixed.has(id)) throw Error(`Course ${raw.id}: invalid anchor ${id}`);
        fixed.add(id);
      }
      return { color, relay, start, end, solution };
    });
    const course = { ...raw, blocked, pairs };
    const paths: GameSnapshot['paths'] = {};
    for (const pair of pairs) {
      const path = [pair.start];
      for (const id of pair.solution.slice(1)) {
        if (!topo.tiles.has(id) || !canStep(course, topo, pair, paths, path, id)) {
          throw Error(`Course ${raw.id}: illegal step for ${pair.color} at ${id}`);
        }
        path.push(id);
      }
      if (!isPairLinked(pair, path)) throw Error(`Course ${raw.id}: incomplete solution`);
      paths[pair.color] = [path];
    }
    return course;
  });
}

const rawEntries = (coursesPayload as { courses: CourseDataEntry[] }).courses;
export const COURSES: CourseDefinition[] = loadAndValidateCourses(rawEntries);

export function getCourseById(id: number): CourseDefinition {
  return COURSES.find((c) => c.id === id) ?? COURSES[0];
}
