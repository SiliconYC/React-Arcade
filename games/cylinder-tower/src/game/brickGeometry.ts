import * as THREE from 'three';

export interface CylinderMetrics {
  columns: number;
  outerRadius: number;
  innerRadius: number;
  rowHeight: number;
  sectorAngle: number;
  wallThickness: number;
}

/**
 * Computes consistent brick aspect ratios so every brick on the outer cylinder face
 * looks approximately square (1:1 aspect ratio) regardless of column count!
 */
export function computeCylinderMetrics(columns: number): CylinderMetrics {
  const outerRadius = 3.2;
  const sectorAngle = (Math.PI * 2) / columns;
  const arcWidth = outerRadius * sectorAngle;
  // Slightly taller-than-wide or nearly square masonry bricks matching the video
  const rowHeight = arcWidth * 0.98;
  const wallThickness = Math.max(0.46, arcWidth * 0.82);
  const innerRadius = outerRadius - wallThickness;

  return {
    columns,
    outerRadius,
    innerRadius,
    rowHeight,
    sectorAngle,
    wallThickness,
  };
}

/**
 * Builds a single curved beveled masonry wedge-brick BufferGeometry oriented
 * along +Z (col = 0 facing the camera), centered vertically at Y = 0.
 *
 * Rotating an instance around Y by `col * sectorAngle` and translating Y by
 * `row * rowHeight` places the brick flush on the hollow cylinder grid with
 * crisp architectural bevel seams between every adjacent brick!
 */
export function createBeveledWedgeBrickGeometry(metrics: CylinderMetrics): THREE.BufferGeometry {
  const { outerRadius, innerRadius, rowHeight, sectorAngle } = metrics;

  // Angular and vertical seam margins so individual brick bevels read cleanly like sculpted masonry
  const angularGap = sectorAngle * 0.068;
  const halfAngle = sectorAngle * 0.5 - angularGap;
  const bevelSize = Math.min(0.038, rowHeight * 0.068);
  const bevelThickness = Math.min(0.036, rowHeight * 0.065);
  const extrudeDepth = Math.max(0.1, rowHeight - bevelThickness * 2 - rowHeight * 0.065);

  const rIn = innerRadius + bevelSize * 0.5;
  const rOut = outerRadius - bevelSize * 0.5;

  // Draw the annular wedge cross-section in XY where +Y maps to +Z after rotateX(-PI/2)
  // Actually: ExtrudeGeometry extrudes along +Z.
  // If we draw the wedge in XZ-equivalent 2D (x = r*sin(a), y = r*cos(a)) and extrude along Z,
  // then rotateX(-PI/2):
  //   (x, y, z) -> (x, z, -y) -> so let's draw y = -r*cos(a) so -y = +r*cos(a) (+Z facing camera)!
  const shape = new THREE.Shape();
  const arcSteps = 3;

  // Outer arc from -halfAngle to +halfAngle
  for (let i = 0; i <= arcSteps; i++) {
    const a = -halfAngle + (i / arcSteps) * (halfAngle * 2);
    const px = Math.sin(a) * rOut;
    const py = -Math.cos(a) * rOut;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }

  // Inner arc back from +halfAngle to -halfAngle
  for (let i = arcSteps; i >= 0; i--) {
    const a = -halfAngle + (i / arcSteps) * (halfAngle * 2);
    const px = Math.sin(a) * rIn;
    const py = -Math.cos(a) * rIn;
    shape.lineTo(px, py);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 2,
  });

  // Center extrusion depth around 0 before rotating into Y-up cylinder space
  geo.translate(0, 0, -extrudeDepth * 0.5);
  geo.rotateX(-Math.PI / 2);

  // Convert to non-indexed so exterior, top-ledge, cut-jamb, and interior faces hold crisp unblended vertex colors
  const finalGeo = geo.index ? geo.toNonIndexed() : geo;
  if (finalGeo !== geo) geo.dispose();

  finalGeo.computeVertexNormals();

  // Normalize UVs into [0..1] tile range for crisp procedural clay texture mapping
  const uv = finalGeo.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 0.75, uv.getY(i) * 0.75);
    }
    uv.needsUpdate = true;
  }

  // Paint strong architectural contrast between bright sunlit exterior, medium cut edges, and deep shaded interior
  const pos = finalGeo.attributes.position;
  const norm = finalGeo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const rSpan = Math.max(0.001, rOut - rIn);

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);

    const r = Math.hypot(px, pz);
    const radialDot = r > 0.0001 ? (px * nx + pz * nz) / r : 0;
    const radialT = THREE.MathUtils.clamp((r - rIn) / rSpan, 0, 1);

    let cr = 1.0;
    let cg = 1.0;
    let cb = 1.0;

    if (ny > 0.55) {
      // Top horizontal ledge: bright warm rim tapering slightly darker toward inner lip
      cr = 0.86 + radialT * 0.24;
      cg = 0.78 + radialT * 0.25;
      cb = 0.68 + radialT * 0.24;
    } else if (ny < -0.55) {
      // Underside face: deep cool-umber shadow
      cr = 0.34;
      cg = 0.25;
      cb = 0.2;
    } else if (radialDot > 0.42) {
      // Exterior curved face: full bright sunlit terracotta
      cr = 1.08;
      cg = 1.01;
      cb = 0.93;
    } else if (radialDot < -0.42) {
      // Interior curved face: deep dark roasted-slate umber for effortless figure-ground separation
      cr = 0.24;
      cg = 0.19;
      cb = 0.19;
    } else {
      // Carved channel side-jamb cross-section: distinct medium sienna gradient from outer to inner edge
      cr = 0.36 + radialT * 0.34;
      cg = 0.26 + radialT * 0.27;
      cb = 0.22 + radialT * 0.2;
    }

    colors[i * 3] = cr;
    colors[i * 3 + 1] = cg;
    colors[i * 3 + 2] = cb;
  }

  finalGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return finalGeo;
}

/**
 * Builds a small beveled cube chunk geometry for exploding ring debris particles.
 */
export function createDebrisChunkGeometry(): THREE.BufferGeometry {
  const s = 0.22;
  const shape = new THREE.Shape();
  shape.moveTo(-s * 0.5, -s * 0.5);
  shape.lineTo(s * 0.5, -s * 0.5);
  shape.lineTo(s * 0.5, s * 0.5);
  shape.lineTo(-s * 0.5, s * 0.5);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: s * 0.82,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 1,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the stepped architectural plinth base (LatheGeometry) that anchors
 * the bottom of the cylindrical brick tower below row 0.
 */
export function createFoundationPlinthGeometry(metrics: CylinderMetrics): THREE.BufferGeometry {
  const rOut = metrics.outerRadius;
  const rIn = metrics.innerRadius * 0.94;
  const points = [
    new THREE.Vector2(rIn, -5.5),
    new THREE.Vector2(rOut + 0.55, -5.5),
    new THREE.Vector2(rOut + 0.55, -2.4),
    new THREE.Vector2(rOut + 0.34, -2.1),
    new THREE.Vector2(rOut + 0.34, -0.9),
    new THREE.Vector2(rOut + 0.14, -0.55),
    new THREE.Vector2(rOut + 0.02, -0.05),
    new THREE.Vector2(rIn, -0.05),
  ];
  const geo = new THREE.LatheGeometry(points, Math.max(32, metrics.columns));
  geo.computeVertexNormals();
  return geo;
}
