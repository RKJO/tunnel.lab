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
 * Znika całkiem przy 1 klatce (nie ma czego planować) — ten sam warunek co
 * dawniej w `AnimationSection` (`clipDuration(clip) <= 0`), tylko przeniesiony
 * na cały pasek. Inaczej zawsze widoczny, z opcjonalną minimalizacją do
 * samego nagłówka (przycisk, nie wymóg — startuje rozwinięty).
 *
 * Props to dokładnie te same nazwy co `FlightPathSection` oczekuje — `{...props}`
 * przechodzi bez przemianowania. `tunedKeyNumber` dochodzi tylko na potrzeby
 * podsumowania w nagłówku paska.
 */
export function TrackBar(props) {
  const [minimized, setMinimized] = useState(false);
  const { clip, selectedKey, player, tunedKeyNumber } = props;
  const duration = clipDuration(clip);
  if (duration <= 0) return null;

  const time = clip.keys[selectedKey]?.t ?? 0;

  return (
    <div className={`trackbar ${minimized ? 'trackbar--min' : ''}`}>
      <div className="trackbar__head">
        <h2 className="trackbar__title">Tor lotu</h2>
        <span className="trackbar__summary">
          klatka {tunedKeyNumber}/{clip.keys.length} · {time.toFixed(1)} s / {duration.toFixed(1)} s
        </span>
        <button type="button" className="btn btn--sm" onClick={() => setMinimized((m) => !m)}>
          {minimized ? 'Rozwiń' : 'Minimalizuj'}
        </button>
      </div>

      <div className="trackbar__body">
        <TrackTimeline clip={clip} selectedKey={selectedKey} onSelect={props.onSelect} player={player} />
        <AnimationSection clip={clip} player={player} />
        <FlightPathSection {...props} />
      </div>
    </div>
  );
}
