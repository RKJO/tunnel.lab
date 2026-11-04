import { useCallback, useEffect, useState } from 'react';
import { poseDiff } from '../poses/diff.js';
import { readAnalysis, spanAt } from './videoSync.js';
import { plural } from './Relations.jsx';

/**
 * Zakładka „Wideo” (plan analizy wideo, Task 5b; wariant C z makiety `docs/makieta/wideo.html`, wybór
 * właściciela 2026-11-04): film z pliku po lewej połowie sceny, awatar w szkicu z filmu po prawej, jeden
 * czas — kontrolki filmu. Analiza to JSON z `tools/pose-from-video/draft.mjs`; różnice wobec suwaków
 * w pasku, „Przyjmij do suwaków” kładzie zaznaczone kąty na zaznaczonym waypoincie jednym krokiem cofnięcia.
 *
 * Film nie wychodzi z przeglądarki (D5 planu): `URL.createObjectURL`, nic nie idzie na serwer. Stan siedzi
 * w `App` (`useVideoAnalysis`), bo czytają go dwa miejsca: okno filmu na scenie i ta zakładka.
 */

// Pod tym progiem wiersz jest szary i domyślnie odznaczony — ten sam próg co bramka w draft.mjs.
const SURE = 0.5;

export function useVideoAnalysis(poseOf) {
  const [film, setFilm] = useState(null); // { url, name }
  const [analysis, setAnalysis] = useState(null); // { name, spans } albo { name, error }
  const [time, setTime] = useState(0);
  useEffect(() => (film ? () => URL.revokeObjectURL(film.url) : undefined), [film]);

  const openFilm = useCallback((file) => {
    setTime(0);
    setFilm(file ? { url: URL.createObjectURL(file), name: file.name } : null);
  }, []);
  const openAnalysis = useCallback(
    async (file) => {
      if (!file) return;
      try {
        setAnalysis({ name: file.name, spans: readAnalysis(JSON.parse(await file.text()), poseOf) });
      } catch (err) {
        setAnalysis({ name: file.name, error: err instanceof SyntaxError ? 'To nie jest plik JSON z draft.mjs.' : err.message });
      }
    },
    [poseOf]
  );
  const span = analysis?.spans ? spanAt(analysis.spans, time) : null;
  return { film, analysis, time, span, openFilm, openAnalysis, setTime, clearAnalysis: () => setAnalysis(null) };
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const seconds = (s) => (Number.isFinite(s) ? s.toLocaleString('pl-PL', { maximumFractionDigits: 1 }) : '…');

/** Lewa połowa sceny: film z kontrolkami przeglądarki; jego czas wybiera odcinek analizy. */
export function FilmPane({ video }) {
  const sync = (e) => video.setTime(e.currentTarget.currentTime);
  return (
    <>
      <div className="filmpane">
        <video src={video.film.url} controls muted playsInline onTimeUpdate={sync} onSeeked={sync} aria-label={`Film ${video.film.name}`} />
        <span className="filmpane__name">Film · {clock(video.time)}</span>
      </div>
      <span className="filmpane__tag">{video.span ? 'Awatar · szkic z filmu' : 'Awatar · suwaki (tu nie ma analizy)'}</span>
    </>
  );
}

const sideMark = { left: 'L', right: 'P' };

export function VideoTab({ video, pose, onAccept }) {
  const { film, analysis, span } = video;
  const rows = span ? poseDiff(pose, span.pose, { confidence: span.confidence }) : [];
  // Ręczne (od)znaczenia, po kluczu suwaka — przeżywają przewijanie filmu między odcinkami.
  const [picked, setPicked] = useState({});
  const keyOf = (r) => `${r.control.path}|${r.side ?? ''}`;
  const isOn = (r) => picked[keyOf(r)] ?? (r.confidence ?? 0) >= SURE;
  const chosen = rows.filter(isOn);

  return (
    <div className="wideo">
      <div className="wideo__col">
        <h4 className="tuner__colname">Film i analiza</h4>
        <div className="filerow">
          <label className="btn btn--sm">
            Wybierz film…
            <input type="file" accept="video/*" hidden onChange={(e) => video.openFilm(e.target.files[0] ?? null)} />
          </label>
          {film && (
            <span className="filerow__name" title={film.name}>
              {film.name}
            </span>
          )}
        </div>
        <p className="panel__note">Film zostaje w przeglądarce — nic nie jest wysyłane.</p>
        <div className="filerow">
          <label className="btn btn--sm">
            Wczytaj analizę (JSON)
            <input type="file" accept="application/json,.json" hidden onChange={(e) => video.openAnalysis(e.target.files[0])} />
          </label>
          {analysis && (
            <span className="filerow__name" title={analysis.name}>
              {analysis.error ? '✕' : '✓'} {analysis.name}
            </span>
          )}
        </div>
        {analysis?.error && (
          <p className="panel__note panel__note--warn" role="alert">
            {analysis.error}
          </p>
        )}
        {analysis?.spans && (
          <p className="panel__note" role="status">
            {span
              ? `Wzorzec: ${span.base.name}, odcinek ${seconds(span.from)}–${seconds(span.to)} s filmu.`
              : `W ${seconds(video.time)} s filmu nie ma analizy — przewiń do odcinka z etykietą.`}
          </p>
        )}
        <div className="wideo__actions">
          <button
            type="button"
            className="btn btn--sm btn--primary"
            disabled={chosen.length === 0}
            onClick={() => onAccept(chosen)}
          >
            Przyjmij do suwaków
          </button>
          <button type="button" className="btn btn--sm" disabled={!analysis} onClick={video.clearAnalysis}>
            Odrzuć
          </button>
        </div>
        {span && (
          <p className="panel__note">
            {chosen.length} {plural(chosen.length, ['zmiana trafi', 'zmiany trafią', 'zmian trafi'])} do „Pozycji ciała”
            na zaznaczonym waypoincie; jeden krok cofnięcia. Ręce z jednego ujęcia mylą się czasem o 30° i więcej —
            porównaj z filmem.
          </p>
        )}
      </div>

      <div className="wideo__col">
        <h4 className="tuner__colname">Różnice wobec suwaków</h4>
        {span && rows.length === 0 && <p className="panel__note">Szkic z tej chwili filmu zgadza się z suwakami.</p>}
        {rows.length > 0 && (
          <div className="diff">
            <div className="diff__row diff__head" aria-hidden="true">
              <span>suwak</span>
              <span className="diff__side">str.</span>
              <span className="diff__deg">Δ</span>
              <span />
              <span className="diff__conf">pewność</span>
            </div>
            {rows.map((r) => {
              const low = (r.confidence ?? 0) < SURE;
              const delta = `${r.delta > 0 ? '+' : '−'}${Math.abs(Math.round(r.delta))}°`;
              const conf = r.confidence === null ? '—' : r.confidence.toLocaleString('pl-PL', { minimumFractionDigits: 2 });
              return (
                <label key={keyOf(r)} className={`diff__row ${low ? 'diff__row--low' : ''}`}>
                  <span className="diff__name">
                    <input
                      type="checkbox"
                      checked={isOn(r)}
                      onChange={(e) => setPicked((p) => ({ ...p, [keyOf(r)]: e.target.checked }))}
                      aria-label={`${r.label}${r.side ? `, ${r.side === 'left' ? 'lewa' : 'prawa'}` : ''}: ${delta}, pewność ${conf}`}
                    />{' '}
                    {r.label}
                  </span>
                  <span className="diff__side">{sideMark[r.side] ?? '—'}</span>
                  <span className="diff__deg">{delta}</span>
                  <span className="diff__bar" aria-hidden="true">
                    <i
                      className={r.delta < 0 ? 'diff__bar--neg' : 'diff__bar--pos'}
                      style={{ width: `${Math.min(50, (Math.abs(r.delta) / 30) * 50)}%` }}
                    />
                  </span>
                  <span className="diff__conf">{conf}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
