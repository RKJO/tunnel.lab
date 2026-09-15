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
 * Header jest zawsze widoczny. Ciało paska ma dwa stany: przy 1 klatce
 * (`clipDuration(clip) <= 0`) pokazuje tylko notatkę + wzorce + "Dodaj klatkę"
 * — to jedyna droga, żeby w ogóle zacząć budować tor, więc NIE może zniknąć
 * razem z resztą (wcześniejsza wersja chowała cały pasek, co blokowało
 * pierwsze użycie: świeży klip ZAWSZE ma 1 klatkę). Przy 2+ klatkach pokazuje
 * pełny `TrackTimeline` + `AnimationSection` + `FlightPathSection` jak dotąd.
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
  const { clip, selectedKey, player, tunedKeyNumber, patterns, onPatternInsert, onAdd, onRemove } =
    props;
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
        {duration > 0 ? (
          <>
            {/*
              Konfiguracja NAD playerem, nie pod nim — właściciel poprosił,
              żeby to wyglądało jak edytor wideo: player (ikony + timeline)
              zawsze na samym dole, ustawienia toru nad nim. FlightPathSection
              ma najwięcej treści (wzorce, suwaki, przypisanie pozy) — to ona
              robi pasek wysokim, więc `.trackbar__flightpath` (tokens.css)
              rozkłada jej wnętrze w kolumny zamiast jednego wysokiego stosu.
            */}
            <div className="trackbar__flightpath">
              <FlightPathSection {...props} />
            </div>

            {/*
              Kolejność od góry do dołu, jak w edytorze wideo: proste "+/-
              klatka" tuż nad linią czasu (właściciel: dodawanie klatek ma
              siedzieć NAD linią, prostymi przyciskami, nie zakopane w
              konfiguracji wyżej), sama linia czasu ze znacznikami, na samym
              dole główne przyciski odtwarzania (środek) + tempo (prawo).
            */}
            <div className="trackbar__player">
              <div className="panel__row trackbar__keyrow">
                <button type="button" className="btn btn--sm" onClick={onAdd}>
                  + Klatka
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={onRemove}
                  disabled={clip.keys.length < 2}
                >
                  − Klatka
                </button>
              </div>
              <TrackTimeline clip={clip} selectedKey={selectedKey} onSelect={props.onSelect} player={player} />
              <AnimationSection clip={clip} player={player} />
            </div>
          </>
        ) : (
          <>
            <p className="panel__note">
              Jedna klatka — postać stoi w miejscu. Dodaj klatkę albo wstaw gotowy
              wzorzec, żeby zacząć planować tor.
            </p>
            <div className="panel__row">
              {patterns.map((pattern) => (
                <button
                  key={pattern.id}
                  type="button"
                  className="btn btn--sm"
                  onClick={() => onPatternInsert(pattern)}
                >
                  {pattern.label}
                </button>
              ))}
            </div>
            <div className="panel__row">
              <button type="button" className="btn btn--sm" onClick={onAdd}>
                Dodaj klatkę
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
