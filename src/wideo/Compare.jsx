import { useEffect, useRef } from 'react';
import { Axis, weakest } from './Axis.jsx';

const COMPARE = { line: 'Linia', side: 'Obok', over: 'Nałożone' };

/** Linia i nałożone wymagają kamery filmu (`eye` Toru): bez niej są wyłączone, z powodem w podpowiedzi. */
export function CompareSwitch({ mode, onMode, reason }) {
  return (
    <div className="seg wapp__compare" role="group" aria-label="Porównanie">
      {Object.entries(COMPARE).map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={`seg__btn ${mode === key ? 'seg__btn--on' : ''}`}
          aria-pressed={mode === key}
          disabled={Boolean(reason) && key !== 'side'}
          title={key === 'side' ? undefined : reason}
          onClick={() => onMode(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Linia między filmem (po lewej) a awatarem: natywny suwak na całym kadrze, więc działa też dotykiem i strzałkami. */
export function CompareLine({ at, onAt }) {
  return (
    <input
      type="range"
      className="wapp__line"
      value={at}
      onChange={(e) => onAt(Number(e.target.value))}
      aria-label="Linia między filmem a awatarem"
      aria-valuetext={`${at} % filmu`}
    />
  );
}

const FRAME = 0.04; // sekundy na jedno naciśnięcie strzałki: około klatki filmu
const tenths = (s) => s.toFixed(1).replace('.', ',');

/** Odtwarzanie pod kadrem: kontrolki przeglądarki leżałyby na filmie pod awatarem. Czas pisze wprost do pól, co klatkę. */
export function Transport({ video }) {
  const { element, track, playing, togglePlay } = video;
  const sure = video.analysis?.draft?.sure;
  const bar = useRef(null);
  const weak = useRef(null);
  const clock = useRef(null);
  useEffect(() => {
    let id = requestAnimationFrame(function tick() {
      const el = element.current;
      if (el && bar.current) {
        const length = Number.isFinite(el.duration) ? el.duration : 0;
        bar.current.max = length;
        bar.current.value = el.currentTime;
        // Poza szkicem awatar stałby zamrożony na obcym ujęciu: `wideo.css` go wtedy chowa.
        const t = track ? el.currentTime - track.offset : 0;
        el.closest('.wapp__stage').dataset.away = Boolean(track) && (t < -FRAME || t > track.clip.waypoints.at(-1).t + FRAME);
        clock.current.textContent = `${tenths(el.currentTime)} / ${tenths(length)} s`;
        weak.current.textContent = weakest(sure, el.currentTime);
      }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [element, track, sure]);
  return (
    <div className="wapp__transport">
      <button type="button" className="btn btn--sm" onClick={togglePlay}>
        {playing ? 'Pauza' : 'Odtwórz'}
      </button>
      <Axis key={video.film.url} video={video}>
        <input
          ref={bar}
          type="range"
          className="wapp__head"
          step={FRAME}
          defaultValue="0"
          onInput={(e) => (element.current.currentTime = Number(e.target.value))}
          aria-label="Czas filmu"
        />
      </Axis>
      <span className="wapp__clock">
        <span ref={clock} />
        {sure && <small>Najsłabszy staw</small>}
        <span ref={weak} />
      </span>
    </div>
  );
}
