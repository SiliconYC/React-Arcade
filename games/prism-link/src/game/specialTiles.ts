import * as THREE from 'three';
import type { Track } from './types';

// Same profile for the two metal rails and the horizontal pipe above them.
// x and height are expressed in tile widths.
export function arch(x: number) {
  return Math.abs(x) >= 0.55 ? 0 : 0.145 * (1 + Math.cos(Math.PI * x / 0.55));
}

export function makeTrack(track: Track, step: number, metal: THREE.Material, inset: THREE.Material, porcelain: THREE.Material) {
  const group = new THREE.Group();
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const tube = (points: THREE.Vector3[], radius: number, material: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 10, false), material);
    group.add(mesh);
  };
  const samples = Array.from({length: 25}, (_, i) => i / 24);
  if (track === 'bridge') {
    // Bend a single rounded ceramic deck to the same profile as the pipe.
    const deck = (width: number, height: number, z: number, mat: THREE.Material) => {
      const radius = height * 0.45;
      const profile = new THREE.Shape();
      const w = width / 2 - radius, h = height / 2 - radius;
      for (let i = 0; i < 4; i++) {
        profile.absarc(i === 0 || i === 3 ? w : -w, i < 2 ? h : -h,
          radius, i * Math.PI / 2, (i + 1) * Math.PI / 2, false);
      }
      const geo = new THREE.ExtrudeGeometry(profile, { depth: 0.94, steps: 40, bevelEnabled: false, curveSegments: 4 });
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getZ(i) - 0.47;
        pos.setXYZ(i, x, pos.getX(i), z + pos.getY(i) + arch(x));
      }
      geo.computeVertexNormals();
      group.add(new THREE.Mesh(geo, mat));
    };
    tube([v(0,-0.44,-0.1), v(0,0.44,-0.1)], 0.165, inset);
    for (const x of [-0.165, 0.165]) {
      tube([v(x,-0.44,0.008), v(x,0.44,0.008)], 0.022, metal);
    }
    deck(0.435, 0.085, -0.008, porcelain);
    deck(0.29, 0.034, 0.022, metal);
    deck(0.15, 0.022, 0.033, inset);
    deck(0.052, 0.013, 0.041, porcelain);
    for (const y of [-0.177, 0.177]) {
      tube(samples.map(t => v((t - 0.5) * 0.94, y, 0.04 + arch((t - 0.5) * 0.94))), 0.022, metal);
    }
  } else {
    const straight = track === 'RL' || track === 'DU';
    const x = track.includes('R') ? 1 : -1;
    const y = track.includes('U') ? 1 : -1;
    // Straight shoulders meet the same 0.34-tile bend used by the pipe.
    const curve = (offset: number, z: number) => {
      if (straight) return samples.map(t => track === 'RL'
        ? v(t * 0.88 - 0.44, offset, z) : v(offset, t * 0.88 - 0.44, z));
      const r = 0.34 + offset;
      const arc = samples.map(t => v(x * (0.34 - r * Math.sin(t * Math.PI / 2)),
        y * (0.34 - r * Math.cos(t * Math.PI / 2)), z));
      return [v(x * 0.44, -y * offset, z), ...arc, v(-x * offset, y * 0.44, z)];
    };
    tube(curve(0, -0.087), 0.16, inset);
    for (const offset of [-0.152, 0.152]) tube(curve(offset, 0.018), 0.032, metal);
  }
  group.scale.setScalar(step);
  return group;
}

// Raised diamond with a low metal seat, a colored socket wall and a
// polished face. The face clears the tube crown (0.158 tile widths).
export function makeRelay(step: number, body: THREE.Material, symbol: THREE.Material, seat: THREE.Material) {
  const group = new THREE.Group();
  const tier = (bottom: number, top: number, z: number, height: number, mat: THREE.Material) => {
    const geo = new THREE.CylinderGeometry(top, bottom, height, 4);
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0, z + height / 2);
    group.add(new THREE.Mesh(geo, mat));
  };
  tier(0.429, 0.402, 0, 0.029, seat);
  tier(0.377, 0.365, 0.028, 0.118, body);
  tier(0.365, 0.306, 0.146, 0.055, body);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.306, 4), symbol);
  face.position.z = 0.202;
  group.add(face);
  group.scale.setScalar(step);
  return group;
}
