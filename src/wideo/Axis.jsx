import { Fragment, useEffect, useRef, useState } from 'react';

const THUMBS = 16;
const CELL = [120, 88]; // piksele jednej klatki na pasku
const EDGES = { from: 'początek', to: 'koniec' };
const JOINTS = {
  shoulder: ['lewy bark', 'prawy bark'],
  elbow: ['lewy łokieć', 'prawy łokieć'],
  hip: ['lewe biodro', 'prawe biodro'],
  knee: ['lewe kolano', 'prawe kolano'],
};
/** Od tej pewności staw wchodzi do szkicu Pozycji (jak w `draft.mjs`). */
const SURE = 0.5;

/** Najmniej pewny staw w chwili `t` filmu, słowami; pusto poza policzonymi klatkami. */
export function weakest(sure, t) {
  const near = sure?.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a), sure[0]);
  if (!near?.joint || Math.abs(near.t - t) > 0.2) return '';
  const [group, side] = near.joint.split('_');
  return `${JOINTS[group][side === 'left' ? 0 : 1]} ${near.sure.toFixed(2).replace('.', ',')}`;
}

/** Klatki filmu na pasku. Rysuje je drugi, niewidoczny odtwarzacz tego samego pliku, więc film na scenie nie skacze. */
function useThumbs(url, canvas) {
  const [length, setLength] = useState(0);
  useEffect(() => {
    const el = Object.assign(document.createElement('video'), { muted: true, preload: 'auto', src: url });
    const ctx = canvas.current.getContext('2d');
    let k = 0;
    const seek = () => (el.currentTime = ((k + 0.5) / THUMBS) * el.duration);
    el.onloadedmetadata = () => {
      if (!Number.isFinite(el.duration)) return; // nagranie bez zapisanej długości: oś zostaje bez klatek
      setLength(el.duration);
      seek();
    };
    el.onseeked = () => {
      // Wycinek ze środka klatki, wypełniający pole: flyer jest w środku kadru, a film bywa pionowy.
      const [w, h] = CELL;
      const cut = Math.min(el.videoWidth / w, el.videoHeight / h);
      ctx.drawImage(el, (el.videoWidth - w * cut) / 2, (el.videoHeight - h * cut) / 2, w * cut, h * cut, k * w, 0, w, h);
      k += 1;
      if (k < THUMBS) seek();
    };
    return () => {
      el.onseeked = null;
      el.removeAttribute('src');
      el.load();
    };
  }, [url, canvas]);
  return length;
}

/**
 * Oś czasu pod filmem: klatki, odcinki do analizy z przeciąganymi końcami i pewność najsłabszego stawu.
 * Końce to natywne suwaki (działa klawiatura); przeciągany pokazuje na filmie swoją chwilę.
 */
export function Axis({ video, children }) {
  const { film, segments, setSegments, element, analysis } = video;
  const canvas = useRef(null);
  const length = useThumbs(film.url, canvas);
  const sure = analysis?.draft?.sure ?? [];
  const at = (t) => `${(Math.min(t, length) / length) * 100}%`;
  const drag = (i, edge, t) => {
    element.current.currentTime = t;
    setSegments((list) => list.map((s, k) => (k !== i ? s : { ...s, [edge]: edge === 'from' ? Math.min(t, s.to) : Math.max(t, s.from) })));
  };
  return (
    <div className="wapp__axis">
      <canvas ref={canvas} width={CELL[0] * THUMBS} height={CELL[1]} aria-hidden="true" />
      {children}
      {length > 0 &&
        segments.map((s, i) => (
          <Fragment key={i}>
            <span className="wapp__span" style={{ left: at(s.from), right: `calc(100% - ${at(s.to)})` }} />
            {Object.entries(EDGES).map(([edge, word]) => (
              <input
                key={edge}
                type="range"
                className="wapp__edge"
                // Przy odcinku bez długości uchwyty leżą na sobie: na wierzchu ten, który ma dokąd pójść.
                style={{ zIndex: edge === 'from' && s.from > length / 2 ? 4 : undefined }}
                max={length}
                step="0.1"
                value={Number(s[edge])}
                onChange={(e) => drag(i, edge, Number(e.target.value))}
                aria-label={`Odcinek ${i + 1}: ${word}`}
                aria-valuetext={`${s[edge].toLocaleString('pl-PL')} s`}
              />
            ))}
          </Fragment>
        ))}
      {length > 0 && sure.length > 1 && (
        <svg className="wapp__sure" viewBox={`0 0 ${length} 1`} preserveAspectRatio="none" role="img" aria-label="Pewność najsłabszego stawu w czasie filmu">
          {sure.map((f, k) => (
            <rect key={f.t} x={f.t} width={Math.min(0.2, (sure[k + 1]?.t ?? f.t + 0.1) - f.t)} y={0.95 - 0.95 * f.sure} height="1" className={f.sure < SURE ? 'wapp__sure--low' : undefined} />
          ))}
        </svg>
      )}
    </div>
  );
}
