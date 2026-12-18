import * as THREE from 'three';
import type { Track } from './types';

// Same profile for the two metal rails and the horizontal pipe above them.
// x and height are expressed in tile widths.
export function arch(x: number) {
  return Math.abs(x) >= 0.55 ? 0 : 0.145 * (1 + Math.cos(Math.PI * x / 0.55));
}

export function makeTrack(track: Track, step: number, metal: THREE.Material, inset: THREE.Material) {
  const group = new THREE.Group();
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const tube = (points: THREE.Vector3[], radius: number, material: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 10, false), material);
    group.add(mesh);
  };
  const samples = Array.from({length: 25}, (_, i) => i / 24);
  if (track === 'bridge') {
    tube([v(0,-0.44,-0.14), v(0,0.44,-0.14)], 0.16, inset);
    for (const y of [-0.16, 0.16]) {
      tube(samples.map(t => v(t - 0.5, y, 0.056 + arch(t - 0.5))), 0.045, metal);
    }
    tube(samples.map(t => v(t - 0.5, 0, arch(t - 0.5) * 4)), 0.125, inset);
    group.children.at(-1)!.scale.z = 0.25;
  } else {
    const straight = track === 'RL' || track === 'DU';
    const x = track.includes('R') ? 1 : -1;
    const y = track.includes('U') ? 1 : -1;
    const curve = (offset: number, z: number) => samples.map(t => {
      if (straight) return track === 'RL' ? v(t * 0.88 - 0.44, offset, z) : v(offset, t * 0.88 - 0.44, z);
      const r = 0.44 + offset;
      return v(x * (0.44 - r * Math.sin(t * Math.PI / 2)), y * (0.44 - r * Math.cos(t * Math.PI / 2)), z);
    });
    tube(curve(0, -0.087), 0.16, inset);
    for (const offset of [-0.152, 0.152]) tube(curve(offset, 0.018), 0.032, metal);
  }
  group.scale.setScalar(step);
  return group;
}

export function makeRelay(step: number, body: THREE.Material, symbol: THREE.Material) {
  const group = new THREE.Group();
  const cut = new THREE.CylinderGeometry(0.26, 0.39, 0.105, 4);
  cut.rotateX(Math.PI / 2);
  cut.translate(0, 0, 0.0525);
  group.add(new THREE.Mesh(cut, body));
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.26, 4), symbol);
  face.position.z = 0.106;
  group.add(face);
  group.scale.setScalar(step);
  return group;
}
