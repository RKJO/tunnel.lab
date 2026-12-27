// src/ui/TrackTimeline.jsx
import { useEffect, useRef } from 'react';
import { Silhouette } from './Silhouette.jsx';
import { VISIBLE_WAYPOINTS, computeTrackTicks } from './trackTimeline.js';
import { howOf } from './waypointPick.js';

const GAP = 32; // px między klatkami z sylwetką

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
 *
 * W Laboratorium (`onRetime`) na klatkach stoją sylwetki, a klatkę przeciągasz w czasie: `onRetime(i, t)`
 * przy każdym ruchu, `onGestureStart`/`onGestureEnd` dookoła, żeby cały gest był jednym krokiem cofania.
 * Z klawiatury to samo robią strzałki na klatce. Palcem przeciągasz klatkę WYBRANĄ (dotknij, potem ciągnij);
 * przesunięcie po pozostałych przewija długi Tor (`touch-action` w CSS).
 *
 * `picked`: numery zaznaczone naraz (Shift+klik, Ctrl+klik — `waypointPick.js`). Przeciągnięcie i strzałki na jednej
 * z nich przesuwają wszystkie, „−" i Delete usuwają wszystkie, a zwykły klik wraca do jednej.
 */
export function TrackTimeline({ clip, selectedWaypoint, picked = [selectedWaypoint], onSelect, player, onAdd, onRemove, dt = 0, poseOf, onRetime, onGestureStart, onGestureEnd }) {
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
  // Klatki bliskie w czasie rozsuwają się na `GAP`, żeby w każdą dało się trafić; czas pokazuje gałka i etykieta.
  const filmLeft = (i) =>
    `min(100% - ${9 + (ticks.length - 1 - i) * GAP}px, max(${ticks.slice(0, i + 1).map((t, j) => `${thumbLeft(t.pct)} + ${(i - j) * GAP}px`).join(', ')}))`;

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

  // Sekundy na piksel z chwili chwycenia: ostatnia klatka wydłuża Tor, więc skala paska idzie za nią.
  const drag = useRef(null);
  // Po przeciągnięciu przeglądarka i tak zgłasza klik — bez tego wracałby od razu do jednej klatki.
  const dragged = useRef(false);
  const grab = (index) => (e) => {
    dragged.current = false;
    // Drugi palec nie przejmuje trwającego gestu, bo zostałby niedomknięty w historii.
    if (e.button !== 0 || index === 0 || drag.current) return;
    if (e.pointerType === 'touch' && index !== selectedWaypoint) return;
    const { width } = e.currentTarget.parentElement.getBoundingClientRect();
    drag.current = { id: e.pointerId, index, x: e.clientX, t: clip.waypoints[index].t, perPx: duration / (width - 18), moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const pull = (e) => {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      // Drżenie palca to jeszcze klik, nie przeciągnięcie.
      if (Math.abs(dx) < 4) return;
      d.moved = true;
      dragged.current = true;
      onGestureStart();
      if (!picked.includes(d.index)) selectTick(d.index);
    }
    onRetime(d.index, d.t + dx * d.perPx);
  };
  const drop = (e) => {
    if (drag.current?.id !== e.pointerId) return;
    if (drag.current.moved) onGestureEnd();
    drag.current = null;
  };
  const nudge = (index, e) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir || index === 0) return;
    e.preventDefault();
    if (!picked.includes(index)) selectTick(index);
    onRetime(index, clip.waypoints[index].t + dir * (e.shiftKey ? 0.5 : 0.1));
  };
  // Backspace, bo na Macu to on jest klawiszem „delete". Tylko na zaznaczonej klatce: fokus z Tab stoi też na innych.
  const removable = Boolean(onRemove) && picked.length < clip.waypoints.length;
  const onKey = (index) => (e) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && removable && picked.includes(index)) {
      e.preventDefault();
      onRemove();
    } else if (onRetime) nudge(index, e);
  };

  // Długi Tor przewija się w bok: ◀ ▶ mają pokazać klatkę, na którą przeszły.
  const active = useRef();
  useEffect(() => {
    if (onRetime) active.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tylko po zmianie wyboru
  }, [selectedWaypoint]);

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
            disabled={!removable}
            title={picked.length > 1 ? `Usuń zaznaczone (${picked.length})` : 'Usuń waypoint'}
            aria-label={picked.length > 1 ? `Usuń zaznaczone waypointy (${picked.length})` : 'Usuń waypoint'}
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
      <div className={`track-timeline__track ${onRetime ? 'track-timeline__track--film' : ''} ${ticks.length > VISIBLE_WAYPOINTS ? 'is-long' : ''}`}>
        <div className="track-timeline__strip" style={{ width: onRetime ? `max(100% - 22px, ${ticks.length * GAP}px)` : `${widthPct}%` }}>
          <div className="track-timeline__ticks">
            {ticks.map((t) => (
              <button
                key={t.index}
                type="button"
                className={`track-timeline__tick ${t.index === selectedWaypoint ? 'is-active' : ''} ${picked.length > 1 && picked.includes(t.index) ? 'is-picked' : ''}`}
                style={{ left: onRetime ? filmLeft(t.index) : thumbLeft(t.pct) }}
                aria-pressed={picked.includes(t.index)}
                onClick={(e) => {
                  if (dragged.current) dragged.current = false;
                  else onSelect(t.index, howOf(e));
                }}
                onKeyDown={onKey(t.index)}
                title={`Waypoint ${t.label} w ${clip.waypoints[t.index].t.toFixed(1)} s${t.hasTune ? ' · ułożona' : ''}${onRetime && t.index ? '. Przeciągnij albo użyj strzałek, żeby zmienić czas' : ''}`}
                {...(onRetime && {
                  ref: t.index === selectedWaypoint ? active : undefined,
                  onPointerDown: grab(t.index),
                  onPointerMove: pull,
                  onPointerUp: drop,
                  onPointerCancel: drop,
                })}
              >
                {onRetime && <Silhouette pose={poseOf(t.index)} />}
                <span>{t.label}</span>
                {onRetime && t.index === selectedWaypoint && (
                  <span className="track-timeline__time">
                    {(clip.waypoints[t.index].t - clip.waypoints[0].t).toFixed(2).replace('.', ',')} s
                  </span>
                )}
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
