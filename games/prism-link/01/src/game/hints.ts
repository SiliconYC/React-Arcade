import { getCubeTopology } from './cubeTopology';
import { canStep, isPairLinked } from './rules';
import type { CourseDefinition, GameSnapshot, PairColorId, TileId } from './types';

export interface Hint {
  color: PairColorId;
  tiles: TileId[];
}

// Only preview. Prefer the player's unfinished line, including reverse starts.
// If an alternate solution obstructs all recommendations, show how to reroute
// the obstructing color instead of deleting it or claiming the board is lost.
export function suggest(course: CourseDefinition, paths: GameSnapshot['paths'], previous: Hint | null): Hint | null {
  const topo = getCubeTopology(course.gridSize);
  const candidates = course.pairs.flatMap(pair => {
    const line = paths[pair.color]?.find(l => l[0] === pair.start || l[0] === pair.end) ?? [];
    const route = line[0] === pair.end ? [...pair.solution].reverse() : pair.solution;
    let common = 0;
    while (common < line.length && line[common] === route[common]) common++;
    if (common === route.length) return [];
    const start = Math.max(0, common - 1);
    const prefix = route.slice(0, start + 1);
    for (const tile of route.slice(start + 1)) {
      if (!canStep(course, topo, pair, paths, prefix, tile)) break;
      prefix.push(tile);
    }
    const connected = isPairLinked(pair, line);
    const reachable = prefix.length === route.length;
    const score = (reachable ? 8 : 0) + (connected ? 0 : 4) + (common ? 2 : 0) +
      (prefix.length > start + 1 ? 1 : 0);
    return [{ color: pair.color, route, start, score }];
  });
  const best = candidates.sort((a, b) => b.score - a.score)[0];
  if (!best) return null;
  const { color, route, start } = best;
  const offset = previous?.color === color && previous.tiles.at(-1) !== route.at(-1)
    ? Math.max(start, route.indexOf(previous.tiles.at(-1)!)) : start;
  return { color, tiles: route.slice(offset, offset + 3) };
}
