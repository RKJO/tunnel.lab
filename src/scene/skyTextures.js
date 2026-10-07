import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { rng } from './sky.js';

/**
 * Tekstury Nieba rysowane w kodzie (D3) — zero plików do pobrania, jak siatka komory
 * w `netTexture.js`. Ziarno stałe: ten sam wygląd przy każdym ładowaniu i w filmie.
 */
export function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Ziemia z wysokości skoku (D6): 16×16 działek, każda podzielona na 1–3 pola w paskach, kępy
 * lasu i dwie drogi przez cały kafel. Drogi i siatka działek dochodzą do krawędzi, a lasy stoją
 * z dala od niej — kafel łączy się bez szwu.
 */
export function useGroundTexture(colors, repeat) {
  const texture = useMemo(() => {
    const tex = canvasTexture(1024, (ctx, size) => {
      const rnd = rng(11);
      const cells = 16;
      const cell = size / cells;
      for (let cy = 0; cy < cells; cy++) {
        for (let cx = 0; cx < cells; cx++) {
          const strips = 1 + Math.floor(rnd() * 3);
          const vertical = rnd() < 0.5;
          const w = cell / strips;
          for (let s = 0; s < strips; s++) {
            ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
            if (vertical) ctx.fillRect(cx * cell + s * w, cy * cell, w, cell);
            else ctx.fillRect(cx * cell, cy * cell + s * w, cell, w);
          }
        }
      }
      ctx.fillStyle = 'rgba(28, 46, 24, 0.6)';
      for (let f = 0; f < 10; f++) {
        const fx = 80 + rnd() * (size - 160);
        const fy = 80 + rnd() * (size - 160);
        for (let k = 0; k < 60; k++) {
          ctx.beginPath();
          ctx.arc(fx + (rnd() - 0.5) * 110, fy + (rnd() - 0.5) * 110, 5 + rnd() * 9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.strokeStyle = '#b8b2a2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.37);
      ctx.lineTo(size, size * 0.37);
      ctx.moveTo(size * 0.62, 0);
      ctx.lineTo(size * 0.62, size);
      ctx.stroke();
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = 8;
    return tex;
  }, [colors, repeat]);

  useEffect(() => () => texture.dispose(), [texture]);

  return texture;
}

/**
 * Kłęby chmur: kilkanaście miękkich, nakładających się kół na przezroczystym tle, po jednym kaflu
 * na wariant. Koła trzymają się z dala od krawędzi — płaszczyzna nie ma widocznych brzegów.
 */
export function useCloudTextures(variants) {
  const textures = useMemo(
    () =>
      Array.from({ length: variants }, (_, v) =>
        canvasTexture(256, (ctx, size) => {
          const rnd = rng(100 + v);
          for (let k = 0; k < 14; k++) {
            const x = size * (0.3 + rnd() * 0.4);
            const y = size * (0.35 + rnd() * 0.3);
            const r = size * (0.1 + rnd() * 0.1);
            const g = ctx.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
            g.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, size, size);
          }
        })
      ),
    [variants]
  );

  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);

  return textures;
}
