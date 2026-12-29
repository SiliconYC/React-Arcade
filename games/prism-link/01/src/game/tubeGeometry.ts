import * as THREE from 'three';
import { getEdgeMidpoint } from './cubeTopology';
import { arch } from './specialTiles';
import { TileGeometryInfo, TileId, Tracks } from './types';

export interface SurfaceMetrics {
  step: number;
  surfaceH: number;
  tubeRadius: number;
  tubeLift: number;
  tubeTop: number;
  puckRadius: number;
  puckHeight: number;
  puckTop: number;
  coreHalf: number;
}

/**
 * Single source of truth for vertical layering of tiles, tubes, and endpoint pucks.
 * Guarantees puck caps sit cleanly above tubes while tubes seat snugly on tile tops.
 */
export function getSurfaceMetrics(gridSize: number): SurfaceMetrics {
  const step = 2 / gridSize;
  const coreHalf = 0.98;
  const surfaceH = 0.012; // Exact top face of beveled ceramic tiles above unit cube 1.0
  const tubeRadius = step * 0.092;
  const tubeLift = surfaceH + tubeRadius * 0.72; // Snugly seated on ceramic surface, zero floating gap
  const tubeTop = tubeLift + tubeRadius;
  const puckRadius = step * 0.295;
  // Puck top rises comfortably above tubeTop so symbol is 100% unobstructed from every angle
  const puckHeight = tubeTop - surfaceH + Math.max(0.018, step * 0.038);
  const puckTop = surfaceH + puckHeight;

  return {
    step,
    surfaceH,
    tubeRadius,
    tubeLift,
    tubeTop,
    puckRadius,
    puckHeight,
    puckTop,
    coreHalf,
  };
}

/**
 * Creates a smoothly beveled circular medallion puck oriented along +Z (face normal).
 */
export function createBeveledPuckGeometry(puckRadius: number, puckHeight: number): THREE.BufferGeometry {
  const bevel = Math.min(puckHeight * 0.26, puckRadius * 0.16);
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(puckRadius * 1.03, 0),
    new THREE.Vector2(puckRadius * 1.01, puckHeight * 0.12),
    new THREE.Vector2(puckRadius, puckHeight - bevel),
  ];

  // Quarter-circle rounded top shoulder
  const shoulderSegs = 6;
  for (let i = 1; i <= shoulderSegs; i++) {
    const a = (i / shoulderSegs) * (Math.PI / 2);
    const r = puckRadius - bevel + Math.cos(a) * bevel;
    const y = puckHeight - bevel + Math.sin(a) * bevel;
    profile.push(new THREE.Vector2(r, y));
  }
  profile.push(new THREE.Vector2(0, puckHeight));

  const geo = new THREE.LatheGeometry(profile, 36);
  // LatheGeometry revolves around +Y; rotate so +Y becomes +Z (outward tile normal)
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a subtle chamfered collar ring seated flush on the ivory tile around each endpoint puck.
 */
export function createPuckCollarGeometry(puckRadius: number): THREE.BufferGeometry {
  const outer = puckRadius * 1.13;
  const inner = puckRadius * 0.96;
  const h = 0.014;
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(inner, 0),
    new THREE.Vector2(outer, 0),
    new THREE.Vector2(outer, h * 0.45),
    new THREE.Vector2(outer - 0.008, h),
    new THREE.Vector2(inner, h),
  ];
  const geo = new THREE.LatheGeometry(profile, 36);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a smooth curved socket fillet (flared collar) where a tube exits an endpoint puck's side wall.
 * Oriented along +Z from z=0 (inside puck perimeter) to z=length (merged seamlessly into tube radius).
 */
export function createJunctionFilletGeometry(tubeRadius: number, length: number): THREE.BufferGeometry {
  const segs = 10;
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    // Concave bell curve flare: wide flush against puck side wall, tangentially meeting tubeRadius at t=1
    const flare = Math.pow(1 - t, 2.2) * 0.42;
    const r = tubeRadius * (1 + flare);
    const y = t * length;
    profile.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(profile, 20);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export interface JunctionSpec {
  position: THREE.Vector3;
  direction: THREE.Vector3;
}

// Keep the logical line intact. At a crystal the two rendered pipes
// terminate in separate sockets, even when the route changes faces.
export function pipeSections(path: TileId[], relay?: TileId): TileId[][] {
  const index = relay ? path.indexOf(relay) : -1;
  return index > 0 && index < path.length - 1
    ? [path.slice(0, index + 1), path.slice(index)]
    : [path];
}

export interface BuiltPathData {
  points: THREE.Vector3[];
  junctions: JunctionSpec[];
}

function getTileFaceTangent(from: TileGeometryInfo, to: TileGeometryInfo): THREE.Vector3 {
  const nFrom = new THREE.Vector3(from.normal.x, from.normal.y, from.normal.z);
  let rawDir: THREE.Vector3;
  if (from.face === to.face) {
    rawDir = new THREE.Vector3(
      to.center.x - from.center.x,
      to.center.y - from.center.y,
      to.center.z - from.center.z,
    );
  } else {
    // Crossing cube edge: outgoing tangent on `from` face is simply `to.normal`!
    rawDir = new THREE.Vector3(to.normal.x, to.normal.y, to.normal.z);
  }
  // Project strictly onto `from` face plane
  rawDir.addScaledVector(nFrom, -rawDir.dot(nFrom));
  if (rawDir.lengthSq() < 1e-6) return new THREE.Vector3(1, 0, 0);
  return rawDir.normalize();
}

/**
 * Generates a dense, smooth, arc-filleted 3D centerline for a cube surface path.
 * - Starts & ends seamlessly inside the side wall of endpoint pucks (never covering the symbol)
 * - Uses true constant-radius circular quarter-arcs for both 90-degree flat turns and 90-degree cube-edge wraps
 */
export function buildSeamlessPathData(
  tileIds: TileId[],
  tiles: Map<TileId, TileGeometryInfo>,
  gridSize: number,
  startIsPuck: boolean,
  endIsPuck: boolean,
  tracks: Tracks = {},
): BuiltPathData | null {
  if (tileIds.length < 2) return null;

  const metrics = getSurfaceMetrics(gridSize);
  const { step, tubeLift, puckRadius } = metrics;
  const cornerRadius = step * 0.34;
  const edgeCoreInset = 0.02; // Matches coreHalf = 0.98 -> concentric with cube edge!

  const junctions: JunctionSpec[] = [];

  // Helper to get raised center of a tile
  const raisedCenter = (t: TileGeometryInfo) =>
    new THREE.Vector3(
      t.center.x + t.normal.x * tubeLift,
      t.center.y + t.normal.y * tubeLift,
      t.center.z + t.normal.z * tubeLift,
    );

  // Build ordered poly-segments with exact circular arcs embedded directly
  const rawPts: THREE.Vector3[] = [];
  const pushPt = (p: THREE.Vector3) => {
    if (rawPts.length === 0 || rawPts[rawPts.length - 1].distanceToSquared(p) > 1e-8) {
      rawPts.push(p);
    }
  };

  // Compute start point (seated inside start puck's lower body, emerging from its side wall)
  const firstTile = tiles.get(tileIds[0]);
  const secondTile = tiles.get(tileIds[1]);
  if (!firstTile || !secondTile) return null;

  const firstCenter = raisedCenter(firstTile);
  if (startIsPuck) {
    const outDir = getTileFaceTangent(firstTile, secondTile);
    // Start inside puck wall so cylinder open end is 100% enclosed inside solid puck
    pushPt(firstCenter.clone().addScaledVector(outDir, puckRadius * 0.42));
    junctions.push({
      position: firstCenter.clone().addScaledVector(outDir, puckRadius * 0.88),
      direction: outDir.clone(),
    });
  } else {
    pushPt(firstCenter);
  }

  // Traverse each step i -> i+1
  for (let i = 0; i < tileIds.length - 1; i++) {
    const curr = tiles.get(tileIds[i])!;
    const next = tiles.get(tileIds[i + 1])!;
    const currCenter = raisedCenter(curr);
    const nextCenter = raisedCenter(next);

    // 1. If we are at an interior tile `curr` (i > 0), handle same-face 90° flat corner fillet
    if (i > 0) {
      const prev = tiles.get(tileIds[i - 1])!;
      if (prev.face === curr.face && curr.face === next.face) {
        const dIn = currCenter.clone().sub(raisedCenter(prev)).normalize();
        const dOut = nextCenter.clone().sub(currCenter).normalize();
        const dot = dIn.dot(dOut);

        if (dot < 0.5) {
          // True circular quarter-arc fillet around this 90° flat turn
          const r = cornerRadius;
          const arcStart = currCenter.clone().addScaledVector(dIn, -r);
          const arcEnd = currCenter.clone().addScaledVector(dOut, r);
          const arcCenter = arcStart.clone().addScaledVector(dOut, r);
          const uVec = arcStart.clone().sub(arcCenter); // length r
          const vVec = arcEnd.clone().sub(arcCenter); // length r

          const segs = 10;
          for (let s = 0; s <= segs; s++) {
            const theta = (s / segs) * (Math.PI / 2);
            const pt = arcCenter
              .clone()
              .addScaledVector(uVec, Math.cos(theta))
              .addScaledVector(vVec, Math.sin(theta));
            pushPt(pt);
          }
        } else {
          // Collinear straight continuation on same face
          pushPt(currCenter);
        }
      } else if (prev.face !== curr.face && curr.face === next.face) {
        // Just came over an edge onto `curr`, now continuing on `curr.face`
        // Check if we turn 90° immediately on `curr`
        const dIn = getTileFaceTangent(prev, curr);
        // Incoming tangent on `curr.face` after folding over edge is `-prev.normal`
        const nPrev = new THREE.Vector3(-prev.normal.x, -prev.normal.y, -prev.normal.z);
        const dOut = nextCenter.clone().sub(currCenter).normalize();
        void dIn;
        if (nPrev.dot(dOut) < 0.5) {
          const r = Math.min(cornerRadius, step * 0.3);
          const arcStart = currCenter.clone().addScaledVector(nPrev, -r);
          const arcEnd = currCenter.clone().addScaledVector(dOut, r);
          const arcCenter = arcStart.clone().addScaledVector(dOut, r);
          const uVec = arcStart.clone().sub(arcCenter);
          const vVec = arcEnd.clone().sub(arcCenter);
          const segs = 10;
          for (let s = 0; s <= segs; s++) {
            const theta = (s / segs) * (Math.PI / 2);
            pushPt(
              arcCenter
                .clone()
                .addScaledVector(uVec, Math.cos(theta))
                .addScaledVector(vVec, Math.sin(theta)),
            );
          }
        } else {
          pushPt(currCenter);
        }
      } else if (prev.face === curr.face && curr.face !== next.face) {
        // Came along `curr.face` and now turning toward an adjacent edge
        const dIn = currCenter.clone().sub(raisedCenter(prev)).normalize();
        const dOut = getTileFaceTangent(curr, next);
        if (dIn.dot(dOut) < 0.5) {
          const r = Math.min(cornerRadius, step * 0.3);
          const arcStart = currCenter.clone().addScaledVector(dIn, -r);
          const arcEnd = currCenter.clone().addScaledVector(dOut, r);
          const arcCenter = arcStart.clone().addScaledVector(dOut, r);
          const uVec = arcStart.clone().sub(arcCenter);
          const vVec = arcEnd.clone().sub(arcCenter);
          const segs = 10;
          for (let s = 0; s <= segs; s++) {
            const theta = (s / segs) * (Math.PI / 2);
            pushPt(
              arcCenter
                .clone()
                .addScaledVector(uVec, Math.cos(theta))
                .addScaledVector(vVec, Math.sin(theta)),
            );
          }
        } else {
          pushPt(currCenter);
        }
      } else {
        // Crossed edge onto `curr`, and immediately crossing another edge onto `next`
        const dIn = new THREE.Vector3(-prev.normal.x, -prev.normal.y, -prev.normal.z);
        const dOut = getTileFaceTangent(curr, next);
        if (dIn.dot(dOut) < 0.5) {
          const r = Math.min(cornerRadius, step * 0.28);
          const arcStart = currCenter.clone().addScaledVector(dIn, -r);
          const arcEnd = currCenter.clone().addScaledVector(dOut, r);
          const arcCenter = arcStart.clone().addScaledVector(dOut, r);
          const uVec = arcStart.clone().sub(arcCenter);
          const vVec = arcEnd.clone().sub(arcCenter);
          const segs = 10;
          for (let s = 0; s <= segs; s++) {
            const theta = (s / segs) * (Math.PI / 2);
            pushPt(
              arcCenter
                .clone()
                .addScaledVector(uVec, Math.cos(theta))
                .addScaledVector(vVec, Math.sin(theta)),
            );
          }
        } else {
          pushPt(currCenter);
        }
      }
    }

    // 2. If curr -> next crosses a 90° cube edge, insert true concentric quarter-circle arc around edge
    if (curr.face !== next.face) {
      const edge = getEdgeMidpoint(curr, next);
      const eVec = new THREE.Vector3(edge.x, edge.y, edge.z);
      const nCurr = new THREE.Vector3(curr.normal.x, curr.normal.y, curr.normal.z);
      const nNext = new THREE.Vector3(next.normal.x, next.normal.y, next.normal.z);

      // Center concentric with cube core edge (0.98)
      const arcOrigin = eVec
        .clone()
        .addScaledVector(nCurr, -edgeCoreInset)
        .addScaledVector(nNext, -edgeCoreInset);
      const arcR = tubeLift + edgeCoreInset;

      const edgeSegs = 10;
      for (let s = 0; s <= edgeSegs; s++) {
        const theta = (s / edgeSegs) * (Math.PI / 2);
        const pt = arcOrigin
          .clone()
          .addScaledVector(nCurr, Math.cos(theta) * arcR)
          .addScaledVector(nNext, Math.sin(theta) * arcR);
        pushPt(pt);
      }
    }
  }

  // Final point (inside end puck wall if linked, or cleanly at tile center if open drawing head)
  const lastTile = tiles.get(tileIds[tileIds.length - 1])!;
  const prevLastTile = tiles.get(tileIds[tileIds.length - 2])!;
  const lastCenter = raisedCenter(lastTile);

  if (endIsPuck) {
    const outDirFromEnd = getTileFaceTangent(lastTile, prevLastTile);
    junctions.push({
      position: lastCenter.clone().addScaledVector(outDirFromEnd, puckRadius * 0.88),
      direction: outDirFromEnd.clone(),
    });
    pushPt(lastCenter.clone().addScaledVector(outDirFromEnd, puckRadius * 0.42));
  } else {
    pushPt(lastCenter);
  }

  // Bridges live on interior tiles. Sample just the straight section above
  // the deck, including strokes paused on its center, leaving the lower lane flat.
  for (let i = 0; i < tileIds.length; i++) {
    const tile = tiles.get(tileIds[i])!;
    if (tracks[tile.id] !== 'bridge') continue;
    const neighbor = tileIds[i - 1] ?? tileIds[i + 1];
    if (tile.neighbors.indexOf(neighbor) >= 2) continue;
    const center = raisedCenter(tile);
    const normal = new THREE.Vector3().copy(tile.normal);
    const at = rawPts.findIndex(pt => pt.distanceToSquared(center) < 1e-8);
    if (at < 0) continue;
    const samples: THREE.Vector3[] = [];
    for (const [dir, count] of [[-1, -12], [1, 1]]) {
      const next = rawPts[at + dir];
      if (!next) {
        if (dir === -1) samples.push(center.clone().addScaledVector(normal, step * arch(0)));
        continue;
      }
      const tangent = next.clone().sub(center).normalize();
      for (let k = count; k <= (dir < 0 ? 0 : 12); k++) {
        const x = Math.abs(k) * 0.55 / 12;
        samples.push(center.clone().addScaledVector(tangent, step * x).addScaledVector(normal, step * arch(x)));
      }
    }
    rawPts.splice(at, 1, ...samples);
  }
  return rawPts.length >= 2 ? { points: rawPts, junctions } : null;
}

/**
 * Builds a twist-free, parallel-transport (Bishop frame) tubular BufferGeometry
 * with optional smooth hemispherical rounded end-caps.
 */
export function createParallelTransportTube(
  points: THREE.Vector3[],
  radius: number,
  radialSegments = 16,
  capStart = false,
  capEnd = false,
): THREE.BufferGeometry {
  const n = points.length;
  const tangents: THREE.Vector3[] = [];

  for (let i = 0; i < n; i++) {
    const t = new THREE.Vector3();
    if (i === 0) {
      t.subVectors(points[1], points[0]);
    } else if (i === n - 1) {
      t.subVectors(points[n - 1], points[n - 2]);
    } else {
      const tIn = new THREE.Vector3().subVectors(points[i], points[i - 1]).normalize();
      const tOut = new THREE.Vector3().subVectors(points[i + 1], points[i]).normalize();
      t.addVectors(tIn, tOut);
      if (t.lengthSq() < 1e-6) t.copy(tOut);
    }
    t.normalize();
    tangents.push(t);
  }

  // Parallel transport frames (zero Frenet twist across 3D cube bends)
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];

  const firstT = tangents[0];
  const ref = Math.abs(firstT.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const n0 = new THREE.Vector3().crossVectors(firstT, ref).normalize();
  const b0 = new THREE.Vector3().crossVectors(firstT, n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  const q = new THREE.Quaternion();
  for (let i = 1; i < n; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i]);
    const ni = normals[i - 1].clone().applyQuaternion(q).normalize();
    // Re-orthogonalize against tangent for numerical precision
    ni.addScaledVector(tangents[i], -ni.dot(tangents[i])).normalize();
    const bi = new THREE.Vector3().crossVectors(tangents[i], ni).normalize();
    normals.push(ni);
    binormals.push(bi);
  }

  const positions: number[] = [];
  const vertNormals: number[] = [];
  const indices: number[] = [];

  const stride = radialSegments + 1;
  let ringCount = 0;

  const pushRing = (
    center: THREE.Vector3,
    nVec: THREE.Vector3,
    bVec: THREE.Vector3,
    tVec: THREE.Vector3,
    ringRadius: number,
    normalAlongT: number,
    normalRadialScale: number,
  ) => {
    for (let j = 0; j <= radialSegments; j++) {
      const phi = (j / radialSegments) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const rx = nVec.x * cosP + bVec.x * sinP;
      const ry = nVec.y * cosP + bVec.y * sinP;
      const rz = nVec.z * cosP + bVec.z * sinP;

      positions.push(
        center.x + rx * ringRadius,
        center.y + ry * ringRadius,
        center.z + rz * ringRadius,
      );

      const nx = rx * normalRadialScale + tVec.x * normalAlongT;
      const ny = ry * normalRadialScale + tVec.y * normalAlongT;
      const nz = rz * normalRadialScale + tVec.z * normalAlongT;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      vertNormals.push(nx / nLen, ny / nLen, nz / nLen);
    }
    ringCount++;
  };

  // Optional smooth hemispherical start cap
  const capLatSegs = 5;
  if (capStart) {
    const c0 = points[0];
    const t0 = tangents[0];
    const nVec = normals[0];
    const bVec = binormals[0];
    for (let k = capLatSegs; k >= 1; k--) {
      const alpha = (k / capLatSegs) * (Math.PI / 2);
      const rRing = Math.cos(alpha) * radius;
      const offset = -Math.sin(alpha) * radius;
      const ringCenter = c0.clone().addScaledVector(t0, offset);
      pushRing(ringCenter, nVec, bVec, t0, rRing, -Math.sin(alpha), Math.cos(alpha));
    }
  }

  // Main tube body rings
  for (let i = 0; i < n; i++) {
    pushRing(points[i], normals[i], binormals[i], tangents[i], radius, 0, 1);
  }

  // Optional smooth hemispherical end cap
  if (capEnd) {
    const cEnd = points[n - 1];
    const tEnd = tangents[n - 1];
    const nVec = normals[n - 1];
    const bVec = binormals[n - 1];
    for (let k = 1; k <= capLatSegs; k++) {
      const alpha = (k / capLatSegs) * (Math.PI / 2);
      const rRing = Math.cos(alpha) * radius;
      const offset = Math.sin(alpha) * radius;
      const ringCenter = cEnd.clone().addScaledVector(tEnd, offset);
      pushRing(ringCenter, nVec, bVec, tEnd, rRing, Math.sin(alpha), Math.cos(alpha));
    }
  }

  // Connect adjacent rings with outward-facing triangles
  for (let r = 0; r < ringCount - 1; r++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = r * stride + j;
      const b = (r + 1) * stride + j;
      const c = (r + 1) * stride + (j + 1);
      const d = r * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(vertNormals, 3));
  geo.setIndex(indices);
  return geo;
}
