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
} from './types';

export interface CoursePackMeta {
  id: CoursePackId;
  label: string;
  labelZh: string;
  gridSize: number;
}

export const COURSE_PACKS: CoursePackMeta[] = [
  { id: 'cube3', label: 'Cube 3×3', labelZh: '六面 3×3', gridSize: 3 },
  { id: 'corner4', label: 'Corner 4×4', labelZh: '棱角 4×4', gridSize: 4 },
  { id: 'meridian4', label: 'Meridian 4×4', labelZh: '子午 4×4', gridSize: 4 },
  { id: 'master5', label: 'Master 5×5', labelZh: '大师 5×5', gridSize: 5 },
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
    const topo = getCubeTopology(raw.gridSize);
    const blocked = raw.blocked as TileId[];
    const blockedSet = new Set<TileId>();

    for (const b of blocked) {
      if (!topo.tiles.has(b)) {
        throw new Error(`Course ${raw.id} (${raw.name}): invalid blocker tile ${b}`);
      }
      blockedSet.add(b);
    }

    const usedTiles = new Set<TileId>();
    const usedColors = new Set<PairColorId>();

    const pairs: CoursePair[] = raw.pairs.map((pairEntry) => {
      const color = pairEntry.color;
      if (!PAIR_COLORS[color]) {
        throw new Error(`Course ${raw.id} (${raw.name}): unknown pair color ${color}`);
      }
      if (usedColors.has(color)) {
        throw new Error(`Course ${raw.id} (${raw.name}): duplicate pair color ${color}`);
      }
      usedColors.add(color);

      const solution = pairEntry.solution as TileId[];
      if (solution.length < 2) {
        throw new Error(`Course ${raw.id} (${raw.name}): pair ${color} solution too short`);
      }

      for (let i = 0; i < solution.length; i++) {
        const tileId = solution[i];
        const tile = topo.tiles.get(tileId);
        if (!tile) {
          throw new Error(`Course ${raw.id} (${raw.name}): invalid tile ${tileId}`);
        }
        if (blockedSet.has(tileId)) {
          throw new Error(`Course ${raw.id} (${raw.name}): path ${color} hits blocked tile ${tileId}`);
        }
        if (usedTiles.has(tileId)) {
          throw new Error(`Course ${raw.id} (${raw.name}): overlapping tile ${tileId} in ${color}`);
        }
        usedTiles.add(tileId);

        if (i > 0) {
          const prev = topo.tiles.get(solution[i - 1])!;
          if (!prev.neighbors.includes(tileId)) {
            throw new Error(
              `Course ${raw.id} (${raw.name}): non-adjacent step ${solution[i - 1]} -> ${tileId} in ${color}`,
            );
          }
        }
      }

      return {
        color,
        start: solution[0],
        end: solution[solution.length - 1],
        solution,
      };
    });

    return {
      id: raw.id,
      pack: raw.pack,
      name: raw.name,
      nameZh: raw.nameZh,
      gridSize: raw.gridSize,
      blocked,
      pairs,
    };
  });
}

const rawEntries = (coursesPayload as { courses: CourseDataEntry[] }).courses;
export const COURSES: CourseDefinition[] = loadAndValidateCourses(rawEntries);

export function getCourseById(id: number): CourseDefinition {
  return COURSES.find((c) => c.id === id) ?? COURSES[0];
}
