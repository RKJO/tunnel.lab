import { useState } from 'react';
import { clipDuration } from '../anim/clip.js';
import { TrackTimeline } from './TrackTimeline.jsx';
import { AnimationSection } from './AnimationSection.jsx';
import { FlightPathSection } from './FlightPathSection.jsx';

/**
 * Tor lotu jako pasek na całą szerokość ekranu, POD panelem bocznym i sceną
 * (`.workarea`), nie w panelu — patrz decyzja #3,
 * docs/superpowers/specs/2026-09-14-control-panel-redesign-design.md.
 *
 * Header jest zawsze widoczny. `FlightPathSection` (pozycja klatki — w tym
 * WYSOKOŚĆ — kurs, przypisanie pozy, wzorce) też jest zawsze widoczna: działa
 * bezpiecznie przy 1 klatce (świeży klip ZAWSZE ją ma), a bez tego instruktor
 * nie miałby jak ustawić wysokości postaci przed dołożeniem drugiej klatki —
 * właściciel zgłosił to jako brakujące sterowanie, nie kosmetykę. Tylko
 * player (`TrackTimeline` + `AnimationSection`, timeline i odtwarzanie) ma
 * dwa stany: przy 1 klatce (`clipDuration(clip) <= 0`, nie ma czego
 * odtwarzać) zastępuje go sama notatka + "Dodaj klatkę".
 *
 * Minimalizacja jest opcją użytkownika (przycisk, startuje rozwinięty), nie
 * wymogiem żeby cokolwiek zobaczyć.
 *
 * Props to dokładnie te same nazwy co `FlightPathSection` oczekuje — `{...props}`
 * przechodzi bez przemianowania. `tunedKeyNumber` dochodzi tylko na potrzeby
 * podsumowania w nagłówku paska.
 */
export function TrackBar(props) {
  const [minimized, setMinimized] = useState(false);
  const { clip, selectedKey, player, tunedKeyNumber, onAdd, onRemove } = props;
  const duration = clipDuration(clip);
  const time = clip.keys[selectedKey]?.t ?? 0;

  return (
    <div className={`trackbar ${minimized ? 'trackbar--min' : ''}`}>
      <div className="trackbar__head">
        <h2 className="trackbar__title">Tor lotu</h2>
        <span className="trackbar__summary">
          klatka {tunedKeyNumber}/{clip.keys.length}
          {duration > 0 && ` · ${time.toFixed(1)} s / ${duration.toFixed(1)} s`}
        </span>
        <button type="button" className="btn btn--sm" onClick={() => setMinimized((m) => !m)}>
          {minimized ? 'Rozwiń' : 'Minimalizuj'}
        </button>
      </div>

      <div className="trackbar__body">
        {/*
          Konfiguracja NAD playerem, nie pod nim — właściciel poprosił,
          żeby to wyglądało jak edytor wideo: player (ikony + timeline)
          zawsze na samym dole, ustawienia toru nad nim. FlightPathSection
          ma najwięcej treści (wzorce, suwaki, przypisanie pozy) — to ona
          robi pasek wysokim, więc `.trackbar__flightpath` (tokens.css)
          rozkłada jej wnętrze w kolumny zamiast jednego wysokiego stosu.
          Zawsze widoczna, niezależnie od liczby klatek — patrz nagłówek pliku.
        */}
        <div className="trackbar__flightpath">
          <FlightPathSection {...props} />
        </div>

        {duration > 0 ? (
          /*
            Kolejność od góry do dołu, jak w edytorze wideo: jedna linia
            nawigacji/edycji klatek (poprzednia, +, −, następna — w tej
            kolejności) tuż nad linią czasu, sama linia czasu ze
            znacznikami, na samym dole główne przyciski odtwarzania
            (środek) + tempo (prawo).
          */
          <div className="trackbar__player">
            <TrackTimeline
              clip={clip}
              selectedKey={selectedKey}
              onSelect={props.onSelect}
              player={player}
              onAdd={onAdd}
              onRemove={onRemove}
            />
            <AnimationSection clip={clip} player={player} />
          </div>
        ) : (
          <div className="panel__section">
            <p className="panel__note">
              Jedna klatka — postać stoi w miejscu. Dodaj klatkę, żeby zacząć
              planować tor (wzorce są wyżej, w konfiguracji toru).
            </p>
            <div className="panel__row">
              <button type="button" className="btn btn--sm" onClick={onAdd}>
                Dodaj klatkę
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
