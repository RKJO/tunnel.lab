import { useMemo, useEffect } from 'react';
import * as THREE from 'three';

/**
 * Siatka podłogi jako jedna tekstura zamiast setek obiektów Line.
 *
 * Prototyp rysował ~168 osobnych THREE.Line z per-wierzchołkowym przycinaniem
 * do koła — to zabija telefon. Tu jest jeden draw call.
 */
export function useNetTexture({ size = 512, cells = 28 } = {}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#141110';
    ctx.fillRect(0, 0, size, size);

    const step = size / cells;
    ctx.strokeStyle = '#4a4340';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i <= cells; i++) {
      const p = Math.round(i * step) + 0.5;
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
    }
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, [size, cells]);

  useEffect(() => () => texture.dispose(), [texture]);

  return texture;
}
