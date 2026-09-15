// src/ui/TrackTimeline.jsx
import { useEffect, useRef } from 'react';
import { clipDuration } from '../anim/clip.js';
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
  const duration = clipDuration(clip);
  const start = clip.keys[0].t;
  const { ticks, dense } = computeTrackTicks(clip);

  // Margines na obu krańcach toru = szerokość jednego typowego odstępu
  // między klatkami — miejsce na "zamknięcie" toru między ostatnią a
  // pierwszą klatką przy pętli (właściciel). Zostaje też bez pętli, żeby
  // układ się nie przeskakiwał między trybami. `thumbLeft` liczy zarówno
  // pozycję znaczników, jak i wcięcie samego suwaka (niżej) z tego samego
  // wzoru, więc gałka zawsze trafia dokładnie pod znacznik klatki.
  const marginFrac = !dense && ticks.length > 1 ? 1 / (ticks.length - 1) : 0;
  const thumbLeft = (f) => `calc(9px + (100% - 18px) * ${marginFrac + (1 - 2 * marginFrac) * f})`;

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
        {dense ? (
          <div className="track-timeline__density" />
        ) : (
          <div className="track-timeline__ticks">
            {ticks.map((t) => (
              <button
                key={t.index}
                type="button"
                className={`track-timeline__tick ${t.index === selectedKey ? 'is-active' : ''}`}
                style={{ left: thumbLeft(t.pct / 100) }}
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
          min="0"
          max={duration}
          step="0.01"
          defaultValue="0"
          onChange={(e) => player.seek(start + parseFloat(e.target.value))}
          style={{
            marginLeft: `calc((100% - 18px) * ${marginFrac})`,
            marginRight: `calc((100% - 18px) * ${marginFrac})`,
            width: `calc(100% - (100% - 18px) * ${marginFrac * 2})`,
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
