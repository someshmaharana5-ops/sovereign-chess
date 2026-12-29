import * as THREE from 'three';
import type { ThemeConfig } from '@shared/themes';

function seededNoise(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createSquareTexture(
  baseHex: string,
  style: ThemeConfig['board']['textureStyle'],
  isLight: boolean
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededNoise(isLight ? 42 : 1337);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (style === 'wood') {
    for (let i = 0; i < 90; i++) {
      const y = rand() * size;
      ctx.strokeStyle = isLight
        ? `rgba(85, 52, 24, ${0.06 + rand() * 0.09})`
        : `rgba(22, 11, 5, ${0.12 + rand() * 0.14})`;
      ctx.lineWidth = 1 + rand() * 2.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= size; x += 32) {
        ctx.lineTo(x, y + Math.sin(x * 0.03 + i) * 3.5);
      }
      ctx.stroke();
    }
  } else if (style === 'marble' || style === 'celestial') {
    for (let v = 0; v < 14; v++) {
      ctx.strokeStyle =
        style === 'celestial'
          ? isLight
            ? `rgba(205, 170, 95, ${0.1 + rand() * 0.14})`
            : `rgba(245, 215, 142, ${0.08 + rand() * 0.1})`
          : isLight
            ? `rgba(145, 128, 108, ${0.09 + rand() * 0.11})`
            : `rgba(230, 185, 90, ${0.07 + rand() * 0.12})`;
      ctx.lineWidth = 0.8 + rand() * 2.2;
      ctx.beginPath();
      let x = rand() * size;
      let y = 0;
      ctx.moveTo(x, y);
      while (y < size) {
        x += (rand() - 0.5) * 36;
        y += 18 + rand() * 24;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (style === 'ice' || style === 'crystal') {
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.03 + rand() * 0.08})`;
      ctx.beginPath();
      const x = rand() * size;
      const y = rand() * size;
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 90, y + (rand() - 0.5) * 90);
      ctx.lineTo(x + (rand() - 0.5) * 90, y + (rand() - 0.5) * 90);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'cosmic') {
    for (let i = 0; i < 120; i++) {
      const r = rand() * 1.8;
      ctx.fillStyle = `rgba(220, 235, 255, ${0.06 + rand() * 0.25})`;
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // stone / obsidian mineral speckles
    for (let i = 0; i < 260; i++) {
      const v = rand() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${0.02 + rand() * 0.05})`;
      ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 3, 2 + rand() * 3);
    }
  }

  // Subtle beveled border frame on every tile for crisp 3D readability
  ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createLabelTexture(text: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = color;
  ctx.font = '600 32px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 32, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
