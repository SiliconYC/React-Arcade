import * as THREE from 'three';
import type { TowerThemePalette } from './types';

export interface ProceduralBrickTextures {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates crisp vertical azure-sky backdrop texture matching the reference video.
 */
export function createSkyBackdropTexture(theme: TowerThemePalette): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, theme.skyTop);
  grad.addColorStop(0.52, theme.skyMid);
  grad.addColorStop(1.0, theme.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Ultra-subtle sunlit atmospheric zenith band
  const sunGlow = ctx.createRadialGradient(32, 120, 10, 32, 180, 260);
  sunGlow.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  sunGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates procedural neutral clay/sandstone micro-grain textures
 * (albedo in SRGB, bump & roughness in linear NoColorSpace).
 * Kept bright-neutral so InstancedMesh per-instance tinting stays rich and accurate.
 */
export function createBrickTextures(renderer: THREE.WebGLRenderer): ProceduralBrickTextures {
  const size = 256;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Deterministic pseudo-random helper
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 1. Albedo clay grain + subtle masonry edge darkening
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  aCtx.fillStyle = '#ede4d8';
  aCtx.fillRect(0, 0, size, size);

  // Fine sandstone speckles & mineral striations
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 1.8;
    const v = rand() > 0.48 ? 248 : 185;
    const alpha = 0.035 + rand() * 0.055;
    aCtx.fillStyle = `rgba(${v}, ${Math.round(v * 0.93)}, ${Math.round(v * 0.84)}, ${alpha})`;
    aCtx.fillRect(x, y, r, r);
  }

  // Soft kiln brush streaks
  for (let i = 0; i < 42; i++) {
    const y = rand() * size;
    const h = 1 + rand() * 2.5;
    aCtx.fillStyle = rand() > 0.5 ? 'rgba(255,248,236,0.045)' : 'rgba(110,65,25,0.055)';
    aCtx.fillRect(0, y, size, h);
  }

  // Subtle recessed mortar frame around tile edges
  aCtx.strokeStyle = 'rgba(72, 34, 8, 0.24)';
  aCtx.lineWidth = 6;
  aCtx.strokeRect(3, 3, size - 6, size - 6);

  // 2. Bump map (grayscale micro-relief)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 2.5;
    const shade = Math.floor(96 + rand() * 68);
    bCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    bCtx.fillRect(x, y, w, w);
  }

  // 3. Roughness map (mostly matte clay with subtle glazed high spots)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1.5 + rand() * 4;
    const shade = Math.floor(145 + rand() * 75);
    rCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    rCtx.fillRect(x, y, w, w);
  }

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

  return {
    albedoMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      albedoMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}
