import { useEffect, useMemo, useState } from 'react';
import { filmPoint } from './filmPoint.js';

// Kości z 17 punktów COCO, pierwszych z 26 punktów Halpe26 (`detect.py`).
const BONES = [[5, 7], [7, 9], [6, 8], [8, 10], [5, 6], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16]];
const SEEN = 0.3; // poniżej detektor zgaduje zasłoniętą część ciała (jak w dopasowaniu)
const NEAR = 0.3; // sekundy wokół chwili kliknięcia, w których znacznik stoi na filmie
const tenth = (t) => Math.round(t * 10);

/**
 * Warstwa na filmie (dziecko `FilmPane`): kogo szkic śledzi. Rysuje szkielet osoby wybranej w bieżącej klatce
 * (`video.frames`, klatki detekcji co 0,1 s) i znacznik kliknięcia w jego chwili, a w trybie „Wskaż flyera”
 * łapie klik i zapisuje go jako `focus` w pikselach filmu. SVG ma `viewBox` w pikselach filmu, więc układa się
 * na filmie wpisanym w okno tak samo jak on (`object-fit: contain`).
 */
export function FlyerPick({ video }) {
  const { element, frames, focus, setFocus, picking, setPicking } = video;
  // Chwila filmu co 0,1 s i jego rozmiar w pikselach; null, dopóki film się nie wczytał.
  const [view, setView] = useState(null);
  const on = picking || Boolean(focus) || Boolean(frames);
  useEffect(() => {
    if (!on) return undefined;
    let id = requestAnimationFrame(function tick() {
      const el = element.current;
      const t = el ? tenth(el.currentTime) : 0;
      setView((v) => (!el?.videoWidth ? null : v?.t === t && v.w === el.videoWidth ? v : { t, w: el.videoWidth, h: el.videoHeight }));
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [on, element]);
  useEffect(() => {
    if (!picking) return undefined;
    const esc = (e) => e.key === 'Escape' && setPicking(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [picking, setPicking]);
  const byTenth = useMemo(() => new Map((frames ?? []).map((f) => [tenth(f.t), f.kps])), [frames]);
  if (!on) return null;

  const click = (e) => {
    const el = element.current;
    const box = el.getBoundingClientRect();
    const point = filmPoint(
      { x: e.clientX - box.left, y: e.clientY - box.top },
      { videoWidth: el.videoWidth, videoHeight: el.videoHeight, clientWidth: box.width, clientHeight: box.height }
    );
    if (!point) return; // pas obok filmu
    setFocus({ t: Math.round(el.currentTime * 100) / 100, ...point });
    setPicking(false);
  };
  const kps = view && byTenth.get(view.t);
  return (
    <div className={`flyerpick ${picking ? 'flyerpick--on' : ''}`} onClick={picking ? click : undefined}>
      {view && (
        <svg viewBox={`0 0 ${view.w} ${view.h}`} aria-hidden="true">
          {kps &&
            BONES.filter(([a, b]) => kps[a][2] >= SEEN && kps[b][2] >= SEEN).map(([a, b]) => (
              <line key={`${a}-${b}`} x1={kps[a][0]} y1={kps[a][1]} x2={kps[b][0]} y2={kps[b][1]} />
            ))}
          {focus && Math.abs(view.t / 10 - focus.t) <= NEAR && <circle className="flyerpick__mark" cx={focus.x} cy={focus.y} r={view.h / 32} />}
        </svg>
      )}
      {picking && <span className="flyerpick__hint">Kliknij flyera · Esc anuluje</span>}
    </div>
  );
}
