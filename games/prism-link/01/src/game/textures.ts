import * as THREE from 'three';
import { PAIR_COLORS, PairColorId, SymbolType } from './types';

function drawSymbolPath(ctx: CanvasRenderingContext2D, symbol: SymbolType, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = r * 0.24;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (symbol) {
    case 'ring': {
      // Circle with crisp center dot
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'diamond': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.78);
      ctx.lineTo(cx + r * 0.78, cy);
      ctx.lineTo(cx, cy + r * 0.78);
      ctx.lineTo(cx - r * 0.78, cy);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'square': {
      const s = r * 0.62;
      const rad = r * 0.2;
      ctx.beginPath();
      ctx.roundRect(cx - s, cy - s, s * 2, s * 2, rad);
      ctx.stroke();
      break;
    }
    case 'orbit': {
      // Concentric bold hollow circle with tiny crescent accent
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.26, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'star': {
      // Crisp 4-point prism star
      const outer = r * 0.85;
      const inner = r * 0.3;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4 - Math.PI / 2;
        const rad = i % 2 === 0 ? outer : inner;
        const x = cx + Math.cos(angle) * rad;
        const y = cy + Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'triangle': {
      const h = r * 0.76;
      ctx.beginPath();
      ctx.moveTo(cx, cy - h);
      ctx.lineTo(cx + h * 0.92, cy + h * 0.72);
      ctx.lineTo(cx - h * 0.92, cy + h * 0.72);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'plus': {
      const arm = r * 0.72;
      ctx.beginPath();
      ctx.moveTo(cx - arm, cy);
      ctx.lineTo(cx + arm, cy);
      ctx.moveTo(cx, cy - arm);
      ctx.lineTo(cx, cy + arm);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export function createNodeTexture(colorId: PairColorId, maxAnisotropy: number): THREE.CanvasTexture {
  const spec = PAIR_COLORS[colorId];
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.56;

  // Full-canvas bleed radial fill prevents any dark UV border artifact
  const grad = ctx.createRadialGradient(cx - 26, cy - 28, 12, cx, cy, radius);
  grad.addColorStop(0, spec.lightHex);
  grad.addColorStop(0.58, spec.hex);
  grad.addColorStop(1, spec.hex);

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Crisp subtle inner highlight ring
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.43, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp white geometric symbol
  drawSymbolPath(ctx, spec.symbol, cx, cy, size * 0.27);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createBlockerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte dark charcoal recessed tile
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#32394a');
  bg.addColorStop(1, '#232836');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle recessed inner border
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  // Crisp amber-orange X matching the video
  ctx.strokeStyle = '#ef9328';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  const m = 82;
  ctx.beginPath();
  ctx.moveTo(m, m);
  ctx.lineTo(size - m, size - m);
  ctx.moveTo(size - m, m);
  ctx.lineTo(m, size - m);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(6, 10, 22, 0.52)');
  grad.addColorStop(0.55, 'rgba(8, 12, 26, 0.22)');
  grad.addColorStop(1, 'rgba(8, 12, 26, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
