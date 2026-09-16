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
 * właściciel zgłosił to jako brakujące sterowanie, nie kosmetykę.
 *
 * `TrackTimeline` (wiersz nawigacji ◀ + − ▶ plus oś czasu) jest RÓWNIEŻ zawsze
 * widoczna, nawet przy 1 klatce — "+" jest jedynym aktywnym przyciskiem
 * (dodanie klatki), reszta (◀, −, ▶) czeka na drugą klatkę, bez osobnego,
 * wielkiego przycisku "Dodaj klatkę" (właściciel: to ma być ten sam mały "+",
 * co przy 2+ klatkach). Tylko `AnimationSection` (odtwarzanie/tempo) i sama
 * oś czasu do przewijania mają sens dopiero od 2 klatek — te dwie części
 * chowają się przy `clipDuration(clip) <= 0`.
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
        {/*
          Strzałka-uchwyt zamiast przycisku tekstowego "Minimalizuj"/"Rozwiń"
          — właściciel: przycisk tekstowy za duży/za mocno rzuca się w oczy
          na pasku, który ma być raczej tłem niż główną akcją.
        */}
        <button
          type="button"
          className="btn btn--icon trackbar__toggle"
          onClick={() => setMinimized((m) => !m)}
          title={minimized ? 'Rozwiń tor lotu' : 'Zwiń tor lotu'}
          aria-label={minimized ? 'Rozwiń tor lotu' : 'Zwiń tor lotu'}
        >
          {minimized ? '▲' : '▼'}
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

        {/*
          Kolejność od góry do dołu, jak w edytorze wideo: jedna linia
          nawigacji/edycji klatek (poprzednia, +, −, następna — w tej
          kolejności) tuż nad linią czasu, sama linia czasu ze znacznikami,
          na samym dole główne przyciski odtwarzania (środek) + tempo (prawo).

          Wiersz nawigacji jest ZAWSZE widoczny, nawet przy 1 klatce —
          właściciel: "Dodaj klatkę" jako osobny, wielki przycisk to za dużo,
          niech to będzie ten sam mały "+", co przy 2+ klatkach (`TrackTimeline`
          sama chowa oś czasu, gdy nie ma czego przewijać, patrz `hasTrack`
          tam). Timeline/odtwarzanie mają sens tylko od 2 klatek w górę.
        */}
        <div className="trackbar__player">
          <TrackTimeline
            clip={clip}
            selectedKey={selectedKey}
            onSelect={props.onSelect}
            player={player}
            onAdd={onAdd}
            onRemove={onRemove}
          />
          {duration > 0 && <AnimationSection clip={clip} player={player} />}
        </div>
        {duration <= 0 && (
          <p className="panel__note">
            Jedna klatka — postać stoi w miejscu. Dodaj kolejną (+ powyżej),
            żeby zacząć planować tor (wzorce są wyżej, w konfiguracji toru).
          </p>
        )}
      </div>
    </div>
  );
}
