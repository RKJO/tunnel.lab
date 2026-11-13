import { useCallback, useMemo } from 'react';
import { applyOverrides } from '../poses/tunable.js';
import { poseIdAt } from '../anim/clip.js';

export function usePoseOf(posesById) {
  /*
   * Pozycja waypointu = jego pozycja katalogowa z nałożonym `tune`.
   *
   * Cache po tożsamości OBIEKTU `tune`, nie waypointu. Różnica jest mierzalna:
   * "zastosuj do wszystkich" daje wszystkim waypointom to samo strojenie, więc po
   * kluczu-waypoincie powstawało 48 osobnych obiektów pozy, a cache'e liczone po
   * tożsamości pozy (zasięg sylwetki, kierunek celujący) budowały 48 rigów
   * zamiast jednego. Waypointy i strojenia są niezmienne — `setWaypointTune` podmienia
   * obiekt, nigdy go nie grzebie — więc wspólna referencja znaczy wspólną pozę.
   *
   * `fallback` jest teraz parametrem, nie zmienną z domknięcia: przy wielu
   * flyerach "pozycja z panelu, gdy waypoint nie ma żadnej" musi się różnić flyer
   * od flyera. Wołający, którym zależy na zapasie (`App`), podają go sami —
   * `sampleClip` w środku `clip.js` woła bez trzeciego argumentu i dostaje `null`,
   * co jest bezpieczne: zapisany tor ma pierwszy waypoint zawsze ostemplowaną.
   */
  // `useMemo` z pustą listą zależności zamiast `useRef`: ten sam efekt (jeden
  // stabilny obiekt na cały czas życia komponentu, mutowany w miejscu), ale
  // `poseOf` czyta go W TRAKCIE RENDERU (patrz niżej) — a to jest bezpieczne
  // tylko dla wartości spoza `useRef`, bo `.current` nie wolno czytać podczas
  // renderu (react-hooks/refs). Cache jest czystą funkcją swoich kluczy
  // (`base`+`at.tune`), więc podwójne wywołanie w StrictMode daje ten sam wynik.
  const tunedPoses = useMemo(() => new WeakMap(), []);
  return useCallback(
    (clip, index, fallback = null) => {
      const at = poseIdAt(clip, index);
      if (!at) return fallback;
      const base = posesById.get(at.poseId) ?? null;
      if (!base || !at.tune) return base;

      const cached = tunedPoses.get(at.tune);
      if (cached && cached.base === base) return cached.pose;

      const tunedPose = applyOverrides(base, at.tune);
      tunedPoses.set(at.tune, { base, pose: tunedPose });
      return tunedPose;
    },
    [posesById, tunedPoses]
  );
}
