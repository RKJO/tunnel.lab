import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { labFrame } from './labFrame.js';

/** Trzyma kadr kamery w wolnym miejscu między panelami (`.scene-wrap`); odmontowany oddaje zwykły kadr. */
export function LabFrame() {
  const canvas = useThree((s) => s.gl.domElement);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls);

  useEffect(() => {
    const free = canvas.closest('.scene-wrap');
    const fit = () => {
      const from = canvas.getBoundingClientRect();
      const { left, top, width, height } = free.getBoundingClientRect();
      const { zoom, x, y } = labFrame({ left: left - from.left, top: top - from.top, width, height }, size);
      camera.zoom = zoom;
      camera.setViewOffset(size.width, size.height, x, y, size.width, size.height);
      // Orbita nie zna `zoom` — bez tego przesuwanie zostawałoby w tyle za kursorem.
      if (controls) controls.panSpeed = 1 / zoom;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(free);
    return () => {
      watch.disconnect();
      camera.zoom = 1;
      camera.clearViewOffset();
      if (controls) controls.panSpeed = 1;
    };
  }, [canvas, camera, size, controls]);

  return null;
}
