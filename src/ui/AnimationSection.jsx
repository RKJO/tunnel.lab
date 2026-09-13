import { useEffect, useRef } from 'react';
import { clipDuration } from '../anim/clip.js';

/**
 * Odtwarzanie toru.
 *
 * Suwak czasu jest NIESTEROWANY: pozycję dopisuje mu pętla `requestAnimationFrame`
 * prosto do DOM-u. Przez stan Reacta znaczyłoby to re-render panelu — a w nim
 * 27 suwaków pozy — sześćdziesiąt razy na sekundę.
 */
export function AnimationSection({ clip, player }) {
  const scrub = useRef();
  const duration = clipDuration(clip);
  const start = clip.keys[0].t;

  useEffect(() => {
    // Przy jednej klatce suwak w ogóle nie jest wyrenderowany — pętla nie ma
    // czego dopisywać, więc nie startuje.
    if (duration <= 0) return undefined;
    let id;
    const tick = () => {
      // Nie nadpisujemy suwaka, który użytkownik właśnie trzyma.
      if (scrub.current && document.activeElement !== scrub.current) {
        scrub.current.value = player.time.current - start;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [player, start, duration]);

  return (
    <div className="panel__section">
      <h3 className="panel__label panel__label--sub">Sterowanie</h3>

      {duration <= 0 ? (
        <p className="panel__note">
          Jedna klatka — nie ma czego odtwarzać. Wstaw wzorzec albo dodaj klatkę.
        </p>
      ) : (
        <>
          <div className="panel__row">
            <button type="button" className="btn btn--sm" onClick={player.toggle}>
              {player.playing ? 'Pauza' : 'Odtwórz'}
            </button>
            <button
              type="button"
              className={`btn btn--sm ${player.loop ? 'btn--on' : ''}`}
              onClick={() => player.setLoop(!player.loop)}
            >
              W kółko
            </button>
            <button type="button" className="btn btn--sm" onClick={() => player.seek(start)}>
              Od początku
            </button>
          </div>

          <label className="tuner__row">
            <span className="tuner__name">
              Czas <em>{duration.toFixed(1)} s</em>
            </span>
            <input
              ref={scrub}
              type="range"
              min="0"
              max={duration}
              step="0.01"
              defaultValue="0"
              onChange={(e) => player.seek(start + parseFloat(e.target.value))}
            />
          </label>

          <label className="tuner__row">
            <span className="tuner__name">
              Tempo <em>{player.speed.toFixed(2)}&times;</em>
            </span>
            <input
              type="range"
              min="0.1"
              max="3"
              step="0.05"
              value={player.speed}
              onChange={(e) => player.setSpeed(parseFloat(e.target.value))}
            />
          </label>

        </>
      )}
    </div>
  );
}
