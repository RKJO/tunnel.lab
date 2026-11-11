import { useCallback, useEffect, useRef, useState } from 'react';
import { poseDiff } from '../poses/diff.js';
import { poseToJSON } from '../poses/schema.js';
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
 * Na komputerze właściciela (2026-11-10) zakładka robi analizę sama: link albo plik, odcinki „od–do” z Pozycją
 * z biblioteki, „Zrób szkic”. Pracuje pomocnik lokalny `tools/pose-from-video/studio.mjs`, wtyczka serwera
 * deweloperskiego Vite. W zbudowanym studiu `LOCAL` jest fałszem: nie ma ani pomocnika, ani tych kontrolek.
 * Każda gałąź pomocnika zaczyna się od `LOCAL`, żeby bundler wyciął ją z wersji produkcyjnej (sprawdzone:
 * w `dist` nie ma adresu pomocnika ani napisów tych kontrolek). Wczytanie gotowego JSON-u działa wszędzie jak dotąd.
 */
const LOCAL = import.meta.env.DEV;
const HELPER = '/local/video/films';
const BUSY = ['download', 'upload', 'detect', 'camera', 'fit'];
const AS_JSON = { 'Content-Type': 'application/json' };

/** Zapytanie do pomocnika; odmowa i błąd przychodzą z polskim opisem w `error`. */
async function helper(path, init) {
  const res = await fetch(`${HELPER}${path}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Pomocnik wideo odpowiedział ${res.status}.`);
  return body;
}

// Pod tym progiem wiersz jest szary i domyślnie odznaczony — ten sam próg co bramka w draft.mjs.
const SURE = 0.5;

export function useVideoAnalysis(poseOf, player) {
  const [film, setFilm] = useState(null); // { url, name }
  // { n, name, spans, track } albo { n, name, error }; szkic z pomocnika niesie też `draft` i `as` (Pozycje albo Tor).
  // `track` = { clip, offset }, gdy analiza jest Torem (`trackOf`), inaczej null.
  const [analysis, setAnalysis] = useState(null);
  useEffect(() => (film ? () => URL.revokeObjectURL(film.url) : undefined), [film]);
  // Praca pomocnika nad filmem: { id, state, progress, error }. Film z dysku trafia do niego dopiero przy
  // pierwszym szkicu (`source`), więc samo otwarcie pliku niczego nie uruchamia.
  const [job, setJob] = useState(null);
  const source = useRef(null);
  // Który film z kolei: odpowiedź pomocnika na temat poprzedniego (pobieranie, wysyłka pliku, pytanie o stan)
  // nie może już niczego podmienić. Rośnie przy każdym nowym filmie.
  const turn = useRef(0);
  const [segments, setSegments] = useState([]); // { from, to, label } w sekundach filmu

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
      source.current = file;
      turn.current += 1;
      setJob(null);
      setSegments([]);
      setAnalysis((a) => (a?.draft ? null : a)); // szkic z pomocnika należał do poprzedniego filmu
    },
    [analysis]
  );
  const showDraft = useCallback(
    (draft, as) => {
      if (!LOCAL) return;
      const name = as === 'track' ? 'Tor z odcinków' : 'Pozycje z odcinków';
      try {
        const spans = readAnalysis(as === 'track' ? [draft.clip] : draft.poses, poseOf);
        setAnalysis({ n: `${draft.n}|${as}`, name, spans, draft, as, track: as === 'track' ? trackOf(draft.clip) : null });
        setAt(locate(spans, time.current));
      } catch (err) {
        setAnalysis({ n: `${draft.n}|${as}`, name, error: err.message });
        setAt(-1);
      }
    },
    [poseOf]
  );
  const openLink = useCallback(async (url) => {
    if (!LOCAL) return;
    // Poprzedni film schodzi od razu: nowy stanie na początku, a stary nie przestawia już czasu.
    source.current = null;
    const mine = ++turn.current;
    time.current = 0;
    setFilm(null);
    setSegments([]);
    setAnalysis((a) => (a?.draft ? null : a));
    setAt(-1);
    setJob({ state: 'download' });
    try {
      const { id } = await helper('', { method: 'POST', headers: AS_JSON, body: JSON.stringify({ url }) });
      if (turn.current === mine) setJob({ id, state: 'download' });
    } catch (err) {
      if (turn.current === mine) setJob({ state: 'error', error: err.message });
    }
  }, []);
  const makeDraft = useCallback(async () => {
    if (!LOCAL) return;
    const mine = turn.current;
    let sent = job?.id;
    setJob((j) => ({ ...j, state: sent ? 'detect' : 'upload', progress: 0, error: undefined }));
    try {
      // Film z dysku: pomocnik dostaje go teraz, raz; przy kolejnym szkicu ma już i plik, i wykryte sekundy.
      sent ??= (await helper(`?name=${encodeURIComponent(source.current.name)}`, { method: 'PUT', body: source.current })).id;
      if (turn.current !== mine) return;
      const poses = [...new Set(segments.map((s) => s.label))].map((slug) => poseToJSON(poseOf(slug)));
      const next = await helper(`/${sent}/draft`, { method: 'POST', headers: AS_JSON, body: JSON.stringify({ segments, poses }) });
      if (turn.current === mine) setJob({ id: sent, ...next });
    } catch (err) {
      if (turn.current === mine) setJob((j) => ({ ...j, id: sent, state: 'error', error: err.message }));
    }
  }, [job, segments, poseOf]);

  // Dopóki pomocnik pracuje, pytamy go co sekundę. Pobrany film staje obok awatara, gotowy szkic idzie do różnic.
  const busy = Boolean(job?.id) && BUSY.includes(job.state);
  const id = job?.id;
  useEffect(() => {
    if (!LOCAL || !busy) return undefined;
    const mine = turn.current;
    const timer = setInterval(async () => {
      try {
        const next = await helper(`/${id}`);
        if (turn.current !== mine) return;
        setJob({ id, ...next });
        if (next.film && !source.current) {
          setFilm((f) => (f?.url === next.film ? f : { url: next.film, name: `${next.name}.mp4` }));
        }
        if (next.draft) showDraft(next.draft, 'pose');
      } catch (err) {
        if (turn.current === mine) setJob({ id, state: 'error', error: err.message });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [busy, id, showDraft]);
  const openAnalysis = useCallback(
    async (file) => {
      // `n`: nowa analiza = świeże zaznaczenia w zakładce (klucz `VideoTab` w `EditColumn`).
      try {
        const data = JSON.parse(await file.text());
        const spans = readAnalysis(data, poseOf);
        setAnalysis({ n: Date.now(), name: file.name, spans, track: trackOf(data) });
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
  const local = { job, busy: BUSY.includes(job?.state), segments, setSegments, openLink, makeDraft, showDraft };
  return { film, analysis, span, track, time, onTime, openFilm, openAnalysis, clearAnalysis, ...clockwork, ...local };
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
 */
export function FilmPane({ video }) {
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
          controls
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
      </div>
      <span className="filmpane__tag">
        {track ? (track.eye ? 'Awatar · Tor z filmu, kamera filmu' : 'Awatar · Tor z filmu') : video.span ? 'Awatar · szkic z filmu' : 'Awatar · suwaki (tu nie ma analizy)'}
      </span>
      {track?.eye && (
        <button type="button" className="filmpane__overlay" aria-pressed={video.overlay} onClick={() => video.setOverlay((on) => !on)}>
          Nałóż film
        </button>
      )}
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

const JOB_NOTE = {
  download: () => 'Pobieram film…',
  upload: () => 'Przekazuję film pomocnikowi…',
  detect: ({ progress = 0 }) => `Wykrywam sylwetkę w zaznaczonych odcinkach: ${Math.round(progress * 100)} %.`,
  camera: ({ progress = 0 }) => `Czytam kamerę filmu: ${Math.round(progress * 100)} %.`,
  fit: () => 'Dopasowuję szkielet do sylwetki…',
};
const tenth = (s) => Math.round(s * 10) / 10;
const whole = (segment) => Number.isFinite(segment.from) && Number.isFinite(segment.to) && segment.to - segment.from >= 0.1;

/**
 * Odcinki do analizy: „Początek” i „Koniec” biorą bieżącą chwilę filmu, liczby da się poprawić ręcznie,
 * Pozycja z biblioteki mówi, od czego liczyć różnice. To samo, co `--segments 0.5-9:belly-neutral` w draft.mjs.
 */
function Segments({ video, poses, current }) {
  const { segments, setSegments, analysis, busy } = video;
  const now = () => tenth(video.time.current);
  const edit = (i, patch) => setSegments((list) => list.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const number = (e) => (e.target.value === '' ? '' : Number(e.target.value));
  const label = poses.some((p) => p.id === current) ? current : poses[0]?.id;
  return (
    <div className="wideo__col">
      <h4 className="tuner__colname">Odcinki do analizy</h4>
      <p className="panel__note">
        Ustaw film tam, gdzie zaczyna się lot w jednej pozycji, i kliknij „Początek”. Na końcu tego lotu kliknij „Koniec”.
      </p>
      <div className="wideo__actions">
        <button type="button" className="btn btn--sm" onClick={() => setSegments((list) => [...list, { from: now(), to: now(), label }])}>
          Początek odcinka
        </button>
        <button type="button" className="btn btn--sm" disabled={!segments.length} onClick={() => edit(segments.length - 1, { to: now() })}>
          Koniec odcinka
        </button>
      </div>
      {segments.map((s, i) => (
        <div className="segrow" key={i}>
          <input
            type="number"
            className="input input--sm input--num"
            min="0"
            step="0.1"
            value={s.from}
            onChange={(e) => edit(i, { from: number(e) })}
            aria-label={`Odcinek ${i + 1}: początek w sekundach`}
          />
          <span aria-hidden="true">–</span>
          <input
            type="number"
            className="input input--sm input--num"
            min="0"
            step="0.1"
            value={s.to}
            onChange={(e) => edit(i, { to: number(e) })}
            aria-label={`Odcinek ${i + 1}: koniec w sekundach`}
            aria-invalid={!whole(s)}
          />
          <select className="input input--sm" value={s.label} onChange={(e) => edit(i, { label: e.target.value })} aria-label={`Odcinek ${i + 1}: Pozycja`}>
            {poses.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn--sm" onClick={() => setSegments((list) => list.filter((_, k) => k !== i))} aria-label={`Usuń odcinek ${i + 1}`}>
            ×
          </button>
        </div>
      ))}
      <div className="wideo__actions">
        <button type="button" className="btn btn--sm btn--primary" disabled={busy || !segments.length || !segments.every(whole)} onClick={video.makeDraft}>
          Zrób szkic
        </button>
      </div>
      {analysis?.draft && (
        <div className="wideo__actions" role="group" aria-label="Szkic jako">
          <span className="panel__note">Szkic jako</span>
          {[
            ['pose', 'Pozycje', 'Jedna Pozycja na odcinek (mediana klatek)'],
            ['track', 'Tor', 'Lot z filmu: położenie w komorze, kurs i ruch ciała co 0,1 s'],
          ].map(([as, name, hint]) => (
            <button
              key={as}
              type="button"
              className={`btn btn--sm ${analysis.as === as ? 'btn--on' : ''}`}
              aria-pressed={analysis.as === as}
              title={hint}
              onClick={() => video.showDraft(analysis.draft, as)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function VideoTab({ video, pose, poses = [], onAccept, onTrack, onSave }) {
  const { film, analysis, span, job, track } = video;
  const [link, setLink] = useState('');
  // Zapis lotu z filmu do biblioteki: nazwa, trwający zapis, opis tego, co zapisano (albo błąd).
  const [saveName, setSaveName] = useState(() => track?.clip.label ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const save = async (as) => {
    setSaving(true);
    try {
      setSaved({ text: await onSave(as, track.clip, saveName.trim()) });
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
    <div className={`wideo ${LOCAL && film ? 'wideo--local' : ''} ${track ? 'wideo--track' : ''}`}>
      <div className="wideo__col">
        <h4 className="tuner__colname">Film i analiza</h4>
        {LOCAL && (
          <form
            className="filerow"
            onSubmit={(e) => {
              e.preventDefault();
              video.openLink(link);
            }}
          >
            <input
              type="url"
              className="input input--sm"
              placeholder="Wklej link do filmu"
              title="Link do jednego filmu z Instagrama albo YouTube"
              aria-label="Link do filmu"
              value={link}
              onChange={(e) => setLink(e.target.value)}
            />
            <button type="submit" className="btn btn--sm" disabled={!link.trim() || video.busy}>
              Pobierz
            </button>
          </form>
        )}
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
        <p className="panel__note">
          {LOCAL
            ? 'Link z Instagrama albo YouTube, albo plik z dysku. Film zostaje na tym komputerze.'
            : 'Film zostaje w przeglądarce — nic nie jest wysyłane.'}
        </p>
        {LOCAL && video.busy && (
          <p className="panel__note" role="status">
            {JOB_NOTE[job.state](job)}
          </p>
        )}
        {LOCAL && job?.state === 'error' && (
          <p className="panel__note panel__note--warn" role="alert">
            {job.error}
          </p>
        )}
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
        {track && (
          <>
            <div className="wideo__actions">
              <button type="button" className="btn btn--sm" onClick={() => onTrack(track.clip)}>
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
              (jeden krok cofnięcia) — poprawiasz i zapisujesz w zakładce „Tor”.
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

      {LOCAL && film && <Segments video={video} poses={poses} current={pose.id} />}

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
