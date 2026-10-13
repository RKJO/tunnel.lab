// src/ui/TrackTimeline.jsx
import { useEffect, useRef } from 'react';
import { computeTrackTicks } from './trackTimeline.js';

/**
 * Suwak czasu z numerowanymi waypointami — połączenie dawnego suwaka "Czas"
 * z `AnimationSection` i płaskiej listy numerów z `FlightPathSection`.
 *
 * Przy torze dłuższym niż `VISIBLE_WAYPOINTS` pasek przewija się w bok zamiast
 * zagęszczać znaczniki — patrz `trackTimeline.js`.
 * Kliknięcie numeru ZAZNACZA waypoint (jak dawna lista); przeciągnięcie suwaka
 * MIĘDZY numerami tylko podgląda interpolację w scenie, bez zmiany zaznaczenia
 * — to jest dokładnie rozróżnienie, o które prosił właściciel przy przeglądzie
 * makiety (docs/superpowers/specs/2026-09-14-control-panel-redesign-design.md).
 *
 * Czas w REFIE, nie w stanie Reacta — ten sam powód co w `AnimationSection`:
 * 60 Hz re-render całego panelu przy odtwarzaniu byłby zbyt drogi.
 */
export function TrackTimeline({ clip, selectedWaypoint, onSelect, player, onAdd, onRemove, dt = 0 }) {
  const scrub = useRef();
  // Czas ZEGARA, w którym ten flyer jest na waypoincie 1 — z jego `dt` (C3).
  const start = clip.waypoints[0].t + dt;
  const { ticks, widthPct, duration, closeSpan } = computeTrackTicks(clip);
  const openDuration = duration - closeSpan;
  // Jeden waypoint: nic do przewijania (`computeTrackTicks` i tak jest
  // bezpieczna na dzielenie przez zero, ale suwak bez drugiego waypointu nie ma
  // czego pokazywać) — zostaje sam wiersz nawigacji z aktywnym "+".
  const hasTrack = clip.waypoints.length > 1;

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

  // Seek robi `onSelect` (App.selectWaypoint, z `dt` flyera) — drugi tutaj
  // przestawiał czas na surowe `t` i gubił opóźnienie (A2, C3).
  const selectTick = (index) => onSelect(index);

  return (
    <div className="track-timeline">
      {/*
        Jedna linia, w tej kolejności (właściciel): poprzedni waypoint,
        + waypoint, − waypoint, następny waypoint — krok i edycja obok siebie,
        zamiast osobnego rzędu na "+/- Waypoint" nad tym.
      */}
      <div className="panel__row track-timeline__nav">
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => selectTick(selectedWaypoint - 1)}
          disabled={selectedWaypoint <= 0}
          title="Poprzedni waypoint"
          aria-label="Poprzedni waypoint"
        >
          ◀
        </button>
        {/* Bez `onAdd` / `onRemove` (tryb „tylko podgląd") zostaje sama nawigacja ◀ ▶. */}
        {onAdd && (
          <button type="button" className="btn btn--icon" onClick={onAdd} title="Dodaj waypoint" aria-label="Dodaj waypoint">
            +
          </button>
        )}
        {onRemove && (
          <button
            type="button"
            className="btn btn--icon"
            onClick={onRemove}
            disabled={clip.waypoints.length < 2}
            title="Usuń waypoint"
            aria-label="Usuń waypoint"
          >
            −
          </button>
        )}
        <button
          type="button"
          className="btn btn--icon"
          onClick={() => selectTick(selectedWaypoint + 1)}
          disabled={selectedWaypoint >= clip.waypoints.length - 1}
          title="Następny waypoint"
          aria-label="Następny waypoint"
        >
          ▶
        </button>
      </div>
      {hasTrack && (
      /*
        Okno przewijane w poziomie: `track` jest widocznym wycinkiem, `strip`
        całym paskiem. Przy 15 waypointach albo mniej strip ma 100% i nic się
        nie przewija; przy dłuższym torze rośnie, a znaczniki zachowują tę samą
        szerokość na sztukę zamiast zlewać się w kreskę (właściciel).

        Suwak czasu siedzi W ŚRODKU stripa, nie obok niego — inaczej gałka
        i znaczniki liczyłyby procenty z dwóch różnych szerokości i rozjechałyby
        się dokładnie wtedy, gdy pasek zaczyna wystawać poza okno.
      */
      <div className="track-timeline__track">
        <div className="track-timeline__strip" style={{ width: `${widthPct}%` }}>
          <div className="track-timeline__ticks">
            {ticks.map((t) => (
              <button
                key={t.index}
                type="button"
                className={`track-timeline__tick ${t.index === selectedWaypoint ? 'is-active' : ''}`}
                style={{ left: thumbLeft(t.pct) }}
                onClick={() => selectTick(t.index)}
                title={`Waypoint ${t.label} w ${clip.waypoints[t.index].t.toFixed(1)} s${t.hasTune ? ' · ułożona' : ''}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        <input
          ref={scrub}
          type="range"
          // Zakres przesunięty o pół przęsła powrotnego w obie strony — ta
          // sama matematyka co `pct` w trackTimeline.js, więc gałka suwaka
          // trafia dokładnie pod znacznik waypointu (właściciel). Bez pętli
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
      </div>
      )}
    </div>
  );
}
