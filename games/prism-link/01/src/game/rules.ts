import type { CourseDefinition, CoursePair, GameSnapshot, TileId, Track } from './types';
import type { CubeTopology } from './cubeTopology';

// getCubeTopology generates neighbors in face-local +X, -X, +row, -row order.
// Both entry and exit must share a lane. Only a bridge has two independent lanes.
export function lane(track: Track | undefined, port: number): number {
  if (port < 0 || port > 3) return -1;
  if (!track) return 0;
  if (track === 'bridge') return port < 2 ? 0 : 1;
  return track.includes('RLDU'[port]) ? 0 : -1;
}

export function portAt(topo: CubeTopology, tile: TileId, neighbor: TileId) {
  return topo.tiles.get(tile)!.neighbors.indexOf(neighbor);
}

export function isPairLinked(pair: CoursePair, path?: TileId[]) {
  if (!path || path.length < 2 || (pair.relay && !path.includes(pair.relay))) return false;
  return (path[0] === pair.start && path.at(-1) === pair.end) ||
    (path[0] === pair.end && path.at(-1) === pair.start);
}

// Shared by drag interpolation, offline solution validation and hint previews.
export function canStep(course: CourseDefinition, topo: CubeTopology, pair: CoursePair,
  paths: GameSnapshot['paths'], path: TileId[], to: TileId): boolean {
  const from = path.at(-1)!;
  if (path.includes(to) || course.blocked.includes(to)) return false;
  const exit = lane(course.tracks[from], portAt(topo, from, to));
  const entry = lane(course.tracks[to], portAt(topo, to, from));
  if (exit < 0 || entry < 0) return false;
  if (path.length > 1) {
    if (from === pair.start || from === pair.end) return false;
    if (exit !== lane(course.tracks[from], portAt(topo, from, path.at(-2)!))) return false;
  }
  if ((to === pair.start || to === pair.end) && (path[0] === pair.start || path[0] === pair.end) && pair.relay && !path.includes(pair.relay)) return false;
  for (const other of course.pairs) {
    if (other.color === pair.color) continue;
    if (to === other.start || to === other.end || to === other.relay) return false;
    for (const occupied of paths[other.color] ?? []) {
      const i = occupied.indexOf(to);
      if (i < 0) continue;
      const neighbor = occupied[i - 1] ?? occupied[i + 1];
      if (course.tracks[to] !== 'bridge' || !neighbor ||
        lane('bridge', portAt(topo, to, neighbor)) === entry) return false;
    }
  }
  return true;
}

// A fast finger may skip at most two tiles. Keep distinct arrivals at the same
// bridge and paths with different relay histories separate during the search.
export function extendStroke(course: CourseDefinition, topo: CubeTopology, pair: CoursePair,
  paths: GameSnapshot['paths'], path: TileId[], to: TileId, reserved: TileId[][] = []): TileId[] | null {
  const adjacent = topo.tiles.get(path.at(-1)!)!.neighbors.includes(to);
  const queue = [path];
  for (const prefix of queue) {
    for (const id of topo.tiles.get(prefix.at(-1)!)!.neighbors) {
      if (adjacent && id !== to) continue;
      if (id !== to && reserved.some(line => line.includes(id))) continue;
      if (!canStep(course, topo, pair, paths, prefix, id)) continue;
      const next = [...prefix, id];
      if (id === to) return next;
      if (next.length < path.length + 3) queue.push(next);
    }
  }
  return null;
}
