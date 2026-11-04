import { useCallback, useEffect, useRef, useState } from 'react';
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
  const [analysis, setAnalysis] = useState(null); // { n, name, spans } albo { n, name, error }
  useEffect(() => (film ? () => URL.revokeObjectURL(film.url) : undefined), [film]);

  // Czas filmu w refie: `timeupdate` idzie ok. 4 razy na sekundę, a studio przerysowuje się dopiero, gdy
  // zmieni się odcinek analizy (`at`). Ref pamięta też chwilę filmu, gdy zakładka znika i wraca.
  const time = useRef(0);
  const [at, setAt] = useState(-1);
  const locate = (spans, t) => (spans ? spans.indexOf(spanAt(spans, t)) : -1);

  const onTime = useCallback(
    (t) => {
      time.current = t;
      setAt(locate(analysis?.spans, t));
    },
    [analysis]
  );
  const openFilm = useCallback(
    (file) => {
      time.current = 0;
      setAt(locate(analysis?.spans, 0));
      setFilm({ url: URL.createObjectURL(file), name: file.name });
    },
    [analysis]
  );
  const openAnalysis = useCallback(
    async (file) => {
      // `n`: nowa analiza = świeże zaznaczenia w zakładce (klucz `VideoTab` w `EditColumn`).
      try {
        const spans = readAnalysis(JSON.parse(await file.text()), poseOf);
        setAnalysis({ n: Date.now(), name: file.name, spans });
        setAt(locate(spans, time.current));
      } catch (err) {
        const error = err instanceof SyntaxError ? 'To nie jest plik JSON z draft.mjs.' : err.message;
        setAnalysis({ n: Date.now(), name: file.name, error });
        setAt(-1);
      }
    },
    [poseOf]
  );
  const clearAnalysis = useCallback(() => {
    setAnalysis(null);
    setAt(-1);
  }, []);
  const span = analysis?.spans?.[at] ?? null;
  return { film, analysis, span, time, onTime, openFilm, openAnalysis, clearAnalysis };
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const seconds = (s) => (Number.isFinite(s) ? s.toLocaleString('pl-PL', { maximumFractionDigits: 1 }) : '…');

/**
 * Lewa połowa sceny: film z kontrolkami przeglądarki; jego czas wybiera odcinek analizy. Zegar w podpisie
 * jest stanem tego okna, nie studia. Po powrocie do zakładki film wraca do chwili, na której stał.
 */
export function FilmPane({ video }) {
  const [shown, setShown] = useState(0);
  const sync = (e) => {
    setShown(e.currentTarget.currentTime);
    video.onTime(e.currentTarget.currentTime);
  };
  return (
    <>
      <div className="filmpane">
        <video
          src={video.film.url}
          controls
          muted
          playsInline
          onLoadedMetadata={(e) => (e.currentTarget.currentTime = video.time.current)}
          onTimeUpdate={sync}
          onSeeked={sync}
          aria-label={`Film ${video.film.name}`}
        />
        <span className="filmpane__name">Film · {clock(shown)}</span>
      </div>
      <span className="filmpane__tag">{video.span ? 'Awatar · szkic z filmu' : 'Awatar · suwaki (tu nie ma analizy)'}</span>
    </>
  );
}

// Plik wybrany drugi raz to też zmiana, a anulowane okno wyboru nie kasuje wczytanego.
const pick = (open) => (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (file) open(file);
};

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
            <input type="file" accept="video/*" hidden onChange={pick(video.openFilm)} />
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
            <input type="file" accept="application/json,.json" hidden onChange={pick(video.openAnalysis)} />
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
              : 'W tej chwili filmu nie ma analizy — przewiń do odcinka z etykietą.'}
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
