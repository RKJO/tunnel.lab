import { useState } from 'react';
import { TUNABLE, getAt, poseToSource } from '../poses/tunable.js';

/**
 * Strojenie pozy na żywo.
 *
 * Kąty w plikach pozycji to wartości startowe zgadnięte z ogólnej wiedzy.
 * Poprawne ustawienie zna instruktor — więc niech je ustawi na modelu, a nie
 * dyktuje liczby. "Kopiuj wartości" zwraca gotowy fragment do wklejenia
 * w poses/<kategoria>/*.js, czyli strojenie kończy się w kodzie, nie w ulotnym
 * stanie przeglądarki.
 */
export function PoseTuner({ pose, overrides, onChange, onReset }) {
  const [copied, setCopied] = useState(false);
  const changed = Object.keys(overrides).length;

  const copy = async () => {
    const text = poseToSource(pose);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard bywa zablokowany (brak HTTPS, odmowa uprawnień) — wtedy
      // konsola jest wystarczającym wyjściem, byle nie zgubić wartości.
      console.log(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <section className="panel__section">
      <h2 className="panel__label">
        Strojenie{changed > 0 ? ` · ${changed} zmian` : ''}
      </h2>

      <div className="tuner">
        {TUNABLE.map(({ path, label, min, max, hint }) => {
          const value = getAt(pose, path) ?? 0;
          return (
            <label key={path} className="tuner__row" title={hint ?? ''}>
              <span className="tuner__name">
                {label}
                <em>{Math.round(value)}&deg;</em>
              </span>
              <input
                type="range"
                min={min}
                max={max}
                step={1}
                value={value}
                onChange={(e) => onChange(path, parseFloat(e.target.value))}
              />
            </label>
          );
        })}
      </div>

      <div className="panel__row">
        <button type="button" className="btn btn--sm" onClick={copy}>
          {copied ? 'Skopiowane' : 'Kopiuj wartości'}
        </button>
        <button
          type="button"
          className="btn btn--sm"
          onClick={onReset}
          disabled={changed === 0}
        >
          Reset
        </button>
      </div>
    </section>
  );
}
