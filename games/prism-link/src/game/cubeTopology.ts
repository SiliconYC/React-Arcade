import { FaceId, TileGeometryInfo, TileId, Vec3Tuple } from './types';

interface FaceBasis {
  normal: Vec3Tuple;
  right: Vec3Tuple;
  down: Vec3Tuple;
}

export const FACE_BASES: Record<FaceId, FaceBasis> = {
  // Top face (+Y): col increases toward +X (right face), row increases toward +Z (left face)
  top: {
    normal: { x: 0, y: 1, z: 0 },
    right: { x: 1, y: 0, z: 0 },
    down: { x: 0, y: 0, z: 1 },
  },
  // Front-left face (+Z): col increases toward +X (center seam), row increases downward (-Y)
  left: {
    normal: { x: 0, y: 0, z: 1 },
    right: { x: 1, y: 0, z: 0 },
    down: { x: 0, y: -1, z: 0 },
  },
  // Front-right face (+X): col increases toward -Z (away from center seam), row increases downward (-Y)
  right: {
    normal: { x: 1, y: 0, z: 0 },
    right: { x: 0, y: 0, z: -1 },
    down: { x: 0, y: -1, z: 0 },
  },
  // Bottom face (-Y)
  bottom: {
    normal: { x: 0, y: -1, z: 0 },
    right: { x: 1, y: 0, z: 0 },
    down: { x: 0, y: 0, z: -1 },
  },
  // Back-right face (-Z)
  backRight: {
    normal: { x: 0, y: 0, z: -1 },
    right: { x: -1, y: 0, z: 0 },
    down: { x: 0, y: -1, z: 0 },
  },
  // Back-left face (-X)
  backLeft: {
    normal: { x: -1, y: 0, z: 0 },
    right: { x: 0, y: 0, z: 1 },
    down: { x: 0, y: -1, z: 0 },
  },
};

export const ALL_FACES: FaceId[] = ['top', 'left', 'right', 'bottom', 'backLeft', 'backRight'];

export function makeTileId(face: FaceId, row: number, col: number): TileId {
  return `${face}:${row}:${col}`;
}

function addVec(a: Vec3Tuple, b: Vec3Tuple, scaleB = 1): Vec3Tuple {
  return {
    x: a.x + b.x * scaleB,
    y: a.y + b.y * scaleB,
    z: a.z + b.z * scaleB,
  };
}

function distSq(a: Vec3Tuple, b: Vec3Tuple): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

export interface CubeTopology {
  gridSize: number;
  activeFaces: FaceId[];
  tiles: Map<TileId, TileGeometryInfo>;
  tileList: TileGeometryInfo[];
}

const topologyCache = new Map<number, CubeTopology>();

/**
 * Builds exact 3D 6-face cube tile positions and geometric adjacency across all 12 cube edges.
 * Every cube is a complete 6-face tiled surface spanning [-1, 1]^3.
 */
export function getCubeTopology(gridSize: number): CubeTopology {
  const cached = topologyCache.get(gridSize);
  if (cached) return cached;

  const tiles = new Map<TileId, TileGeometryInfo>();
  const tileList: TileGeometryInfo[] = [];
  const step = 2 / gridSize;

  for (const face of ALL_FACES) {
    const basis = FACE_BASES[face];
    for (let row = 0; row < gridSize; row++) {
      for (let col = 0; col < gridSize; col++) {
        const u = -1 + (col + 0.5) * step;
        const v = -1 + (row + 0.5) * step;
        const center: Vec3Tuple = {
          x: basis.normal.x + basis.right.x * u + basis.down.x * v,
          y: basis.normal.y + basis.right.y * u + basis.down.y * v,
          z: basis.normal.z + basis.right.z * u + basis.down.z * v,
        };
        const id = makeTileId(face, row, col);
        const info: TileGeometryInfo = {
          id,
          face,
          row,
          col,
          center,
          normal: basis.normal,
          right: basis.right,
          down: basis.down,
          neighbors: [],
        };
        tiles.set(id, info);
        tileList.push(info);
      }
    }
  }

  // Exact 3D cross-edge neighbor discovery across all 6 faces (every tile has degree 4)
  const eps = 1e-4;
  for (const tile of tileList) {
    const tangents: Vec3Tuple[] = [
      tile.right,
      { x: -tile.right.x, y: -tile.right.y, z: -tile.right.z },
      tile.down,
      { x: -tile.down.x, y: -tile.down.y, z: -tile.down.z },
    ];

    for (const dir of tangents) {
      const half = addVec(tile.center, dir, step * 0.5);
      const isEdge =
        (Math.abs(Math.abs(half.x) - 1) < eps && Math.abs(dir.x) > 0.5) ||
        (Math.abs(Math.abs(half.y) - 1) < eps && Math.abs(dir.y) > 0.5) ||
        (Math.abs(Math.abs(half.z) - 1) < eps && Math.abs(dir.z) > 0.5);

      const candidateCenter = isEdge
        ? addVec(half, tile.normal, -step * 0.5)
        : addVec(tile.center, dir, step);

      for (const other of tileList) {
        if (other.id !== tile.id && distSq(other.center, candidateCenter) < 1e-3) {
          tile.neighbors.push(other.id);
          break;
        }
      }
    }
  }

  const topo: CubeTopology = {
    gridSize,
    activeFaces: ALL_FACES,
    tiles,
    tileList,
  };
  topologyCache.set(gridSize, topo);
  return topo;
}

/**
 * Computes the shared 3D edge midpoint between two adjacent tiles on different faces.
 */
export function getEdgeMidpoint(a: TileGeometryInfo, b: TileGeometryInfo): Vec3Tuple {
  const ax =
    Math.abs(a.normal.x) > 0.5
      ? a.normal.x
      : Math.abs(b.normal.x) > 0.5
        ? b.normal.x
        : (a.center.x + b.center.x) * 0.5;
  const ay =
    Math.abs(a.normal.y) > 0.5
      ? a.normal.y
      : Math.abs(b.normal.y) > 0.5
        ? b.normal.y
        : (a.center.y + b.center.y) * 0.5;
  const az =
    Math.abs(a.normal.z) > 0.5
      ? a.normal.z
      : Math.abs(b.normal.z) > 0.5
        ? b.normal.z
        : (a.center.z + b.center.z) * 0.5;
  return { x: ax, y: ay, z: az };
}

/**
 * Shortest valid path of length <= maxSteps between `from` and `to` through allowed tiles,
 * used so fast drags smoothly step across corners and cube edges without skipping.
 */
export function findShortStepPath(
  topology: CubeTopology,
  from: TileId,
  to: TileId,
  canEnter: (id: TileId) => boolean,
  maxSteps = 3,
): TileId[] | null {
  if (from === to) return [];
  const startTile = topology.tiles.get(from);
  if (!startTile) return null;

  if (startTile.neighbors.includes(to)) {
    return canEnter(to) ? [to] : null;
  }

  const queue: { id: TileId; path: TileId[] }[] = [{ id: from, path: [] }];
  const visited = new Set<TileId>([from]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.path.length >= maxSteps) continue;

    const info = topology.tiles.get(current.id);
    if (!info) continue;

    for (const nextId of info.neighbors) {
      if (visited.has(nextId)) continue;
      if (!canEnter(nextId)) continue;
      const nextPath = [...current.path, nextId];
      if (nextId === to) {
        return nextPath;
      }
      visited.add(nextId);
      queue.push({ id: nextId, path: nextPath });
    }
  }
  return null;
}
