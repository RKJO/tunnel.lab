import { useLayoutEffect, useState } from 'react';
import { useProgress } from '@react-three/drei';
import { dropBoot, nextProgress } from './loading.js';

/**
 * Ekran wczytywania sceny: kropka akcentu, napis i cienki pasek postępu z `useProgress` (drei).
 * Wygląd (klasy `.loader*`) jest w `index.html`, razem z kopią tego znacznika — ma być na ekranie, zanim
 * przyjdzie paczka JS i fonty; tu tylko ta sama klasa i ten sam układ, żeby przejęcie było niewidoczne.
 *
 * `scoped` = kolejny epizod (po pierwszym odsłonięciu): zakrywa samą scenę (`.scene-wrap`), nie panele.
 * `complete` odsłania przez krótki zanik; potem ekran zostaje w drzewie jako `visibility: hidden`, czyli bez
 * miejsca w drzewie dostępności i bez przechwytywania myszy. Nowy epizod to nowy `key` (Stage) — pasek
 * zaczyna od zera, bo drei trzyma wartość po poprzedniej partii.
 */
export function SceneLoader({ label, complete, scoped }) {
  // Poza wczytywaniem drei oddaje starą wartość (100) — liczy się tylko trwająca partia.
  const raw = useProgress((s) => (s.active ? s.progress : 0));
  const [peak, setPeak] = useState(0);
  const next = nextProgress(peak, raw);
  if (next !== peak) setPeak(next);

  // Statyczny ekran z index.html robił to samo, zanim ruszył React — tu go zastępujemy w tej samej klatce.
  useLayoutEffect(dropBoot, []);

  return (
    <div
      className={`loader${scoped ? ' loader--scene' : ''}${complete ? ' loader--out' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="loader__text">
        <span className="loader__dot" aria-hidden="true" />
        {label}
      </div>
      <div className="loader__bar" aria-hidden="true">
        <div className="loader__fill" style={{ width: `${complete ? 100 : peak}%` }} />
      </div>
    </div>
  );
}
