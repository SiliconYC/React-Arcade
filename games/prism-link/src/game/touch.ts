import type { CourseDefinition, GameSnapshot, TileId } from './types';
import { isPairLinked } from './rules';

export function strokeSource(course: CourseDefinition, paths: GameSnapshot['paths'],
  tile: TileId, nearby = false) {
  return course.pairs.find(pair => {
    const parts = paths[pair.color] ?? [];
    const linked = isPairLinked(pair, parts[0]);
    if (tile === pair.start || tile === pair.end) return !nearby || !linked;
    if (linked) return false;
    if (tile === pair.relay) return true;
    return parts.some(line => nearby || course.tracks[tile] === 'bridge'
      ? line.at(-1) === tile || line[0] === tile : line.includes(tile));
  });
}

// Probe the visible surface, not projected tile centers: a hidden endpoint on
// the rear face must never steal a touch. Ambiguous misses stay unassigned.
export function pickAnchor(course: CourseDefinition, paths: GameSnapshot['paths'],
  direct: TileId | null, sample: (dx: number, dy: number) => TileId | null) {
  if (direct && strokeSource(course, paths, direct)) return direct;
  if (direct && course.blocked.includes(direct)) return null;
  for (const radius of [4, 8]) {
    let match: TileId | null = null;
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const tile = sample(radius * Math.cos(angle), radius * Math.sin(angle));
      if (!tile || tile === direct || !strokeSource(course, paths, tile, true)) continue;
      if (match && tile !== match) return null;
      match = tile;
    }
    if (match) return match;
  }
  return null;
}

// CSS pixels, independent of the device pixel ratio.
export function dragThreshold(drawing: boolean, overBoard: boolean, touch: boolean, snapped = false) {
  if (!touch) return 2;
  if (drawing) return snapped ? 9 : 6;
  return overBoard ? 16 : 6;
}
