import { useLayoutEffect, useState } from 'react';
import { dropBoot } from './loading.js';

/**
 * Ekran wczytywania sceny: dwa łuki kręcące się w przeciwne strony („E · Nawiew”), bez napisu na ekranie —
 * `label` czyta tylko czytnik. Wygląd (klasy `.loader*`) jest w `index.html`, razem z kopią tego znacznika — ma
 * być na ekranie, zanim przyjdzie paczka JS; tu ten sam układ, żeby przejęcie było niewidoczne.
 *
 * `scoped` = kolejny epizod (po pierwszym odsłonięciu): zakrywa samą scenę (`.scene-wrap`), nie panele.
 * `complete` odsłania przez krótki zanik; potem ekran zostaje w drzewie jako `visibility: hidden`, czyli bez
 * miejsca w drzewie dostępności i bez przechwytywania myszy.
 */
export function SceneLoader({ label, complete, scoped }) {
  // Faza obrotu ekranu z index.html, który ten zaraz zastąpi — łuki nie skaczą przy przejęciu.
  const [phase] = useState(() => document.querySelector('#boot circle')?.getAnimations?.()[0]?.currentTime ?? 0);
  // Statyczny ekran z index.html robił to samo, zanim ruszył React — tu go zastępujemy w tej samej klatce.
  useLayoutEffect(dropBoot, []);

  return (
    <div
      className={`loader${scoped ? ' loader--scene' : ''}${complete ? ' loader--out' : ''}`}
      role="status"
      aria-live="polite"
    >
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" style={{ '--phase': `${-phase}ms` }}>
        <circle cx="32" cy="32" r="27" stroke="#ef3b24" strokeDasharray="52 118" />
        <circle cx="32" cy="32" r="16" stroke="#f3ece3" strokeDasharray="30 71" />
      </svg>
      <span className="loader__label">{label}</span>
    </div>
  );
}
