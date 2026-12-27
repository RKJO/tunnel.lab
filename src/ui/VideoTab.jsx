import { useCallback, useEffect, useRef, useState } from 'react';
import { poseDiff } from '../poses/diff.js';
import { readAnalysis, spanAt, trackOf } from './videoSync.js';
import { plural } from './Relations.jsx';

/**
 * Zakładka „Wideo” (plan analizy wideo, Task 5b; wariant C z makiety `docs/makieta/wideo.html`, wybór
 * właściciela 2026-11-04): film z pliku po lewej połowie sceny, awatar w szkicu z filmu po prawej, jeden
 * czas — kontrolki filmu. Analiza to JSON z `tools/pose-from-video/draft.mjs`; różnice wobec suwaków
 * w pasku, „Przyjmij do suwaków” kładzie zaznaczone kąty na zaznaczonym waypoincie jednym krokiem cofnięcia.
 * Analiza będąca Torem (`analysis.track`) leci: awatar jest tam, gdzie flyer na filmie, w czasie filmu
 * (`seek` = zegar studia), a „Przenieś Tor do edycji” robi z niej Tor aktywnego flyera.
 *
 * Film nie wychodzi z przeglądarki (D5 planu): `URL.createObjectURL`, nic nie idzie na serwer. Stan siedzi
 * w `App` (`useVideoAnalysis`), bo czytają go dwa miejsca: okno filmu na scenie i ta zakładka.
 *
 * Szkic z filmu (link albo plik → odcinki → „Zrób szkic”) robi osobna aplikacja `npm run wideo` (`src/wideo/`);
 * tu zostaje to, co działa też na produkcji: wczytanie gotowego JSON-u, różnice, Tor obok filmu i jego zapis.
 */
// Pod tym progiem wiersz jest szary i domyślnie odznaczony — ten sam próg co bramka w draft.mjs.
const SURE = 0.5;

/**
 * Film i analiza, wspólne dla zakładki studia i aplikacji „Wideo” (`src/wideo/useLocalFilm.js` dokłada tam
 * pomocnika). `load` czyta analizę (`readAnalysis`, `trackOf`) i ustawia ją razem z odcinkiem pod czasem filmu.
 */
export function useVideoAnalysis(poseOf, player) {
  const [film, setFilm] = useState(null); // { url, name }
  // { n, name, spans, track } albo { n, name, error }; szkic z pomocnika niesie też `draft` i `as` (Pozycje albo Tor).
  // `track` = { clip, offset }, gdy analiza jest Torem (`trackOf`), inaczej null.
  const [analysis, setAnalysis] = useState(null);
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
  // `n`: nowa analiza = świeże zaznaczenia w zakładce (klucz `VideoTab` w `EditColumn`); `read` daje dane analizy.
  // Oddaje Tor z analizy albo `null`.
  const load = useCallback(
    (n, name, read, extra = {}) => {
      try {
        const data = read();
        const spans = readAnalysis(data, poseOf);
        const track = trackOf(data);
        setAnalysis({ n, name, spans, track, ...extra });
        setAt(locate(spans, time.current));
        return track;
      } catch (err) {
        const error = err instanceof SyntaxError ? 'To nie jest plik JSON z draft.mjs.' : err.message;
        setAnalysis({ n, name, error, ...extra });
        setAt(-1);
        return null;
      }
    },
    [poseOf]
  );
  const openAnalysis = useCallback(
    async (file) => {
      const text = await file.text();
      return load(Date.now(), file.name, () => JSON.parse(text));
    },
    [load]
  );
  const clearAnalysis = useCallback(() => {
    setAnalysis(null);
    setAt(-1);
  }, []);
  const span = analysis?.spans?.[at] ?? null;
  // Tor z filmu leci w czasie filmu: zegarem studia jest wtedy film (`FilmPane`), a przyciski odtwarzania
  // studia sterują filmem (`togglePlay`, tempo i pętla playera), więc film i Tor startują i stają razem.
  const track = analysis?.track ?? null;
  const element = useRef(null);
  const [playing, setPlaying] = useState(false);
  // Film nałożony na scenę widzianą przez kamerę filmu (`FilmOverlay`), tylko z Torem, który ją niesie.
  const [overlay, setOverlay] = useState(false);
  const togglePlay = useCallback(() => {
    const el = element.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {}); // przerwane odtwarzanie (pauza tuż po starcie) to nie błąd
    else el.pause();
  }, []);
  const clockwork = { element, playing, setPlaying, togglePlay, overlay, setOverlay, studioClock: player.time, flags: player.flags, exporting: player.exporting, setClock: player.seek, stop: player.stop, speed: player.speed, loop: player.loop };
  return { film, setFilm, analysis, span, track, time, onTime, openFilm, openAnalysis, load, clearAnalysis, ...clockwork };
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const seconds = (s) => (Number.isFinite(s) ? s.toLocaleString('pl-PL', { maximumFractionDigits: 1 }) : '…');

/**
 * Lewa połowa sceny: film z kontrolkami przeglądarki; jego czas wybiera odcinek analizy. Zegar w podpisie
 * jest stanem tego okna, nie studia. Po powrocie do zakładki film wraca do chwili, na której stał.
 *
 * Z Torem z filmu film i Tor mają jeden zegar, filmu: co klatkę jego czas trafia do zegara studia. Gdy zegar
 * studia przestawi ktoś inny (klik w punkt na osi czasu, przeciągnięcie osi, „Od początku”), film idzie tam
 * za nim. Własne odtwarzanie studia staje, bo liczyłoby drugi zegar obok filmu.
 *
 * `children` to warstwa na filmie (aplikacja „Wideo”: wskazanie flyera), `bare`: bez kontrolek na filmie i bez
 * „Nałóż film”, bo aplikacja „Wideo” ma własne pod kadrem. `corrected`: obok leci Tor z edytora, nie szkic z pliku.
 */
export function FilmPane({ video, still = 'Awatar · suwaki (tu nie ma analizy)', bare = false, corrected = false, children }) {
  const [shown, setShown] = useState(0);
  const { track, element, studioClock, flags, exporting, setClock, stop, setPlaying, speed, loop } = video;
  useEffect(() => {
    if (!track) return undefined;
    let last = null; // co ta pętla ostatnio wpisała do zegara studia
    let id = requestAnimationFrame(function tick() {
      const el = element.current;
      // Eksport wideo ustawia czas sam, klatka po klatce: film mu go wtedy nie nadpisuje.
      if (exporting.current) last = null;
      else if (el) {
        if (flags.current.playing) stop();
        if (last !== null && studioClock.current !== last) el.currentTime = Math.max(0, studioClock.current + track.offset);
        last = el.currentTime - track.offset;
        setClock(last);
      }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [track, element, studioClock, flags, exporting, setClock, stop]);
  const rate = track ? speed : 1;
  useEffect(() => {
    if (element.current) element.current.playbackRate = rate;
  }, [element, rate]);
  // Okno filmu znika razem z zakładką: nic już nie gra.
  useEffect(() => () => setPlaying(false), [setPlaying]);
  const sync = (e) => {
    setShown(e.currentTarget.currentTime);
    video.onTime(e.currentTarget.currentTime);
  };
  return (
    <>
      <div className="filmpane">
        <video
          ref={element}
          src={video.film.url}
          controls={!bare}
          muted
          playsInline
          loop={Boolean(track) && loop}
          onLoadedMetadata={(e) => {
            e.currentTarget.currentTime = video.time.current;
            e.currentTarget.playbackRate = rate; // nowy film zaczyna z tempem 1
          }}
          onTimeUpdate={sync}
          onSeeked={sync}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          aria-label={`Film ${video.film.name}`}
        />
        <span className="filmpane__name">Film · {clock(shown)}</span>
        {children}
      </div>
      <span className="filmpane__tag">
        {track
          ? `Awatar · Tor z filmu${corrected ? ' po poprawkach' : ''}${track.eye ? ', kamera filmu' : ''}`
          : video.span
            ? 'Awatar · szkic z filmu'
            : still}
      </span>
      {track?.eye && !bare && (
        <button type="button" className="filmpane__overlay" aria-pressed={video.overlay} onClick={() => video.setOverlay((on) => !on)}>
          Nałóż film
        </button>
      )}
    </>
  );
}

// Plik wybrany drugi raz to też zmiana, a anulowane okno wyboru nie kasuje wczytanego.
export const pick = (open) => (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (file) open(file);
};

const sideMark = { left: 'L', right: 'P' };

export function VideoTab({ video, corrected = null, draftNote, pose, onOpen, onAccept, onTrack, onSave }) {
  const { film, analysis, span, track } = video;
  // Zapis lotu z filmu do biblioteki: nazwa, trwający zapis, opis tego, co zapisano (albo błąd).
  const [saveName, setSaveName] = useState(() => track?.clip.label ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const save = async (as) => {
    setSaving(true);
    try {
      setSaved({ text: await onSave(as, corrected ?? track.clip, saveName.trim()) });
    } catch (err) {
      setSaved({ text: `Nie zapisano: ${err.message}`, error: true });
    } finally {
      setSaving(false);
    }
  };
  const rows = span ? poseDiff(pose, span.pose, { confidence: span.confidence }) : [];
  // Ręczne (od)znaczenia, po kluczu suwaka — przeżywają przewijanie filmu między odcinkami.
  const [picked, setPicked] = useState({});
  const keyOf = (r) => `${r.control.path}|${r.side ?? ''}`;
  const isOn = (r) => picked[keyOf(r)] ?? (r.confidence ?? 0) >= SURE;
  const chosen = rows.filter(isOn);

  return (
    <div className={`wideo ${track ? 'wideo--track' : ''}`}>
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
            <input type="file" accept="application/json,.json" hidden onChange={pick(onOpen)} />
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
        {draftNote && (
          <p className={`panel__note ${draftNote.retry ? 'panel__note--warn' : ''}`} role="status">
            {draftNote.text}{' '}
            {draftNote.retry && (
              <button type="button" className="linkbtn" onClick={draftNote.retry}>
                Ponów
              </button>
            )}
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
        {track && (
          <>
            <div className="wideo__actions">
              <button
                type="button"
                className="btn btn--sm"
                title={corrected ? 'Zastępuje poprawiony Tor szkicem z pliku (cofa to Ctrl+Z)' : undefined}
                onClick={() => onTrack(track.clip)}
              >
                Przenieś Tor do edycji
              </button>
            </div>
            <div className="wideo__actions" role="group" aria-label="Zapisz lot z filmu">
              <input
                className="input input--sm"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="Nazwa"
                aria-label="Nazwa zapisu z filmu"
              />
              <span className="panel__note">Zapisz jako</span>
              {[
                ['track', 'Tor', 'Cały lot jako jeden Tor'],
                ['figure', 'Figurę', 'Figura z jednym flyerem na całym Torze'],
                ['sequence', 'Sekwencję', 'Każdy odcinek filmu jako Figura z własnym Torem, po kolei'],
              ].map(([as, name, hint]) => (
                <button key={as} type="button" className="btn btn--sm" title={hint} disabled={saving || !saveName.trim()} onClick={() => save(as)}>
                  {name}
                </button>
              ))}
            </div>
            {saved && (
              <p className={`panel__note ${saved.error ? 'panel__note--warn' : ''}`} role="status">
                {saved.text}
                {saved.error ? '' : ' Nieopublikowane — są w bibliotece studia.'}
              </p>
            )}
            <p className="panel__note">
              Awatar leci po Torze z filmu: położenie w komorze, kurs i ułożenie ciała. Kamera filmu jest przyjęta od strony
              widowni; odległość od kamery to najsłabsza część szkicu. „Przenieś Tor do edycji” wstawia go jako Tor w studiu
              (jeden krok cofnięcia): poprawiasz go w zakładce „Waypoint”, a tutaj obok filmu leci już poprawiony i taki
              się zapisuje.
            </p>
          </>
        )}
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
