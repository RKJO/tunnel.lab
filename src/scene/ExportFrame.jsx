import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/**
 * Płótno w rozmiarze filmu, dopóki okno eksportu jest otwarte (spec eksport-wideo, D8).
 *
 * Bufor rysowania dostaje wymiar filmu, CSS zostaje — `object-fit: contain` na
 * `.scene-wrap--export canvas` pokazuje kadr z pasami, czyli dokładnie przyszły film.
 * Sprawdzane CO KLATKĘ, bo R3F przy zmianie okna sam ustawia płótno z powrotem; priorytet −3,
 * żeby zdążyć przed `CameraRig` (−2) i `OrbitControls` (−1). Ujemny, bo dodatni odebrałby R3F
 * automatyczne rysowanie. Odmontowanie oddaje rozmiar i proporcję z BIEŻĄCEGO stanu R3F.
 */
export function ExportFrame({ width, height }) {
  const get = useThree((s) => s.get);

  useFrame(({ gl, camera }) => {
    if (gl.domElement.width === width && gl.domElement.height === height) return;
    gl.setPixelRatio(1);
    gl.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }, -3);

  useEffect(
    () => () => {
      const { gl, camera, size, viewport } = get();
      gl.setPixelRatio(viewport.dpr);
      gl.setSize(size.width, size.height, false);
      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();
    },
    [get]
  );

  return null;
}
