// src/ui/TrackTimeline.jsx
import { useEffect, useRef } from 'react';
import { computeTrackTicks } from './trackTimeline.js';

/**
 * Suwak czasu z numerowanymi klatkami — połączenie dawnego suwaka "Czas"
 * z `AnimationSection` i płaskiej listy numerów z `FlightPathSection`.
 * Kliknięcie numeru ZAZNACZA klatkę (jak dawna lista); przeciągnięcie suwaka
 * MIĘDZY numerami tylko podgląda interpolację w scenie, bez zmiany zaznaczenia
 * — to jest dokładnie rozróżnienie, o które prosił właściciel przy przeglądzie
 * makiety (docs/superpowers/specs/2026-09-14-control-panel-redesign-design.md).
 *
 * Czas w REFIE, nie w stanie Reacta — ten sam powód co w `AnimationSection`:
 * 60 Hz re-render całego panelu przy odtwarzaniu byłby zbyt drogi.
 */
export function TrackTimeline({ clip, selectedKey, onSelect, player, onAdd, onRemove }) {
  const scrub = useRef();
  const start = clip.keys[0].t;
  const { ticks, dense, duration, closeSpan } = computeTrackTicks(clip);
  const openDuration = duration - closeSpan;

  // Wcięcie gałki suwaka (18px, patrz ::-webkit-slider-thumb w tokens.css) —
  // `pct` już ma wliczony margines na przejście 12→1 (closeSpan, patrz
  // trackTimeline.js), więc tu wystarczy sam fizyczny promień gałki.
  const thumbLeft = (pct) => `calc(9px + (100% - 18px) * ${pct / 100})`;

  useEffect(() => {
    let id;
    const tick = () => {
      if (scrub.current && document.activeElement !== scrub.current) {
        scrub.current.value = player.time.current - start;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [player, start]);

  const selectTick = (index) => {
    onSelect(index);
    player.seek(clip.keys[index].t);
  };

  return (
    <div className="track-timeline">
      {/*
        Jedna linia, w tej kolejności (właściciel): poprzednia klatka,
        + klatka, − klatka, następna klatka — krok i edycja obok siebie,
        zamiast osobnego rzędu na "+/- Klatka" nad tym.
      */}
      <div className="panel__row track-timeline__nav">
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => selectTick(selectedKey - 1)}
          disabled={selectedKey <= 0}
          title="Poprzednia klatka"
          aria-label="Poprzednia klatka"
        >
          ◀
        </button>
        <button type="button" className="btn btn--icon" onClick={onAdd} title="Dodaj klatkę" aria-label="Dodaj klatkę">
          +
        </button>
        <button
          type="button"
          className="btn btn--icon"
          onClick={onRemove}
          disabled={clip.keys.length < 2}
          title="Usuń klatkę"
          aria-label="Usuń klatkę"
        >
          −
        </button>
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => selectTick(selectedKey + 1)}
          disabled={selectedKey >= clip.keys.length - 1}
          title="Następna klatka"
          aria-label="Następna klatka"
        >
          ▶
        </button>
      </div>
      <div className="track-timeline__track">
        {closeSpan > 0 && (
          <>
            {/* Wizualny łącznik "tu wraca tor" — połowa przęsła przed
                klatką 1, połowa za ostatnią (patrz trackTimeline.js). */}
            <div
              className="track-timeline__loop-link track-timeline__loop-link--lead"
              style={{ width: thumbLeft((closeSpan / 2 / duration) * 100) }}
            />
            <div
              className="track-timeline__loop-link track-timeline__loop-link--trail"
              style={{ width: thumbLeft((closeSpan / 2 / duration) * 100) }}
            />
          </>
        )}
        {dense ? (
          <div className="track-timeline__density" />
        ) : (
          <div className="track-timeline__ticks">
            {ticks.map((t) => (
              <button
                key={t.index}
                type="button"
                className={`track-timeline__tick ${t.index === selectedKey ? 'is-active' : ''}`}
                style={{ left: thumbLeft(t.pct) }}
                onClick={() => selectTick(t.index)}
                title={`Klatka ${t.label} w ${clip.keys[t.index].t.toFixed(1)} s${t.hasTune ? ' · ułożona' : ''}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        <input
          ref={scrub}
          type="range"
          // Zakres przesunięty o pół przęsła powrotnego w obie strony — ta
          // sama matematyka co `pct` w trackTimeline.js, więc gałka suwaka
          // trafia dokładnie pod znacznik klatki (właściciel). Bez pętli
          // closeSpan=0 i zakres wraca do zwykłego 0..openDuration.
          min={-closeSpan / 2}
          max={openDuration + closeSpan / 2}
          step="0.01"
          defaultValue="0"
          onChange={(e) => {
            const clamped = Math.max(0, Math.min(openDuration, parseFloat(e.target.value)));
            player.seek(start + clamped);
          }}
        />
      </div>

      {dense && (
        <details className="fold">
          <summary className="fold__head">
            Lista klatek (dokładny numer, do zakresów wzorca)
          </summary>
          <div className="panel__stack track-timeline__list">
            {ticks.map((t) => (
              <button
                key={t.index}
                type="button"
                className={`btn ${t.index === selectedKey ? 'btn--on' : ''}`}
                onClick={() => selectTick(t.index)}
              >
                {t.label} · {clip.keys[t.index].t.toFixed(1)} s
                {t.hasTune ? ' · ułożona' : ''}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
