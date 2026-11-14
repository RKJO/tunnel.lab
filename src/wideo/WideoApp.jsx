import { useCallback, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from '../scene/Scene.jsx';
import { VIEWS, DEFAULT_FOV } from '../scene/CameraRig.jsx';
import { SCENERY_KEY, normalizeScenery } from '../scene/sky.js';
import { DEFAULT_AVATAR } from '../scene/avatars.js';
import { emptyClip } from '../anim/clip.js';
import { POSES } from '../poses/index.js';
import { poseFromRecord } from '../data/repo.js';
import { read } from '../data/store.js';
import { useClipPlayer } from '../ui/useClipPlayer.js';
import { usePoseOf } from '../ui/usePoseOf.js';
import { FilmPane, pick } from '../ui/VideoTab.jsx';
import { useLocalFilm } from './useLocalFilm.js';
import { Segments } from './Segments.jsx';
import './wideo.css';

const JOB_NOTE = {
  download: () => 'Pobieram film…',
  upload: () => 'Przekazuję film pomocnikowi…',
  queued: () => 'Czeka w kolejce…',
  detect: ({ progress = 0 }) => `Wykrywam sylwetkę w zaznaczonych odcinkach: ${Math.round(progress * 100)} %.`,
  camera: ({ progress = 0 }) => `Czytam kamerę filmu: ${Math.round(progress * 100)} %.`,
  fit: () => 'Dopasowuję szkielet do sylwetki…',
  body3d: ({ progress = 0 }) => `Szkic szybki gotowy, liczę dokładny: ${Math.round(progress * 100)} %.`,
};
const STILL = emptyClip();
const ORIGIN = { x: 0, z: 0 };
const AVATARS = [DEFAULT_AVATAR];
const noop = () => {};

/** Stan pomocnika (`/local/video/health`) jako zdania pod kolejką: czego brakuje i co zrobić. */
function healthNotes(health) {
  if (!health) return [];
  if (health.error) return ['Pomocnik nie odpowiada.'];
  const notes = [];
  if (!health.sam) notes.push('Tryb dokładny niedostępny. Zainstaluj SAM 3D Body: tools/pose-from-video/body3d-setup.sh, potem uruchom npm run wideo ponownie.');
  if (!health.key) notes.push('Szkice nie będą wgrywane: brak klucza WIDEO_API_TOKEN.');
  return notes;
}

/**
 * Aplikacja „Wideo” (`npm run wideo`, układ C z makiet 13.11): film na całą szerokość, pod nim odcinki
 * i „Zrób szkic”, kolejka w szufladzie z lewej. Kolejka ma na razie jeden film, bo pomocnik liczy jeden naraz.
 * Gotowy szkic leci obok filmu na scenie studia (`Scene`): jeden flyer, Pozycja odcinka albo Tor szkicu
 * przez kamerę filmu, bez biblioteki i bez edytora.
 */
export function WideoApp() {
  const [health, setHealth] = useState(null);
  // Katalog Pozycji z produkcji (przez pomocnika); bez niego wbudowany, z powodem w notce.
  const [records, setRecords] = useState({ list: [], pending: true });
  useEffect(() => {
    fetch('/local/video/health')
      .then((res) => res.json())
      .then(setHealth, () => setHealth({ error: true }));
    fetch('/local/video/poses')
      .then(async (res) => {
        if (!res.ok) return { list: [], error: (await res.json().catch(() => ({}))).error };
        const list = await res.json().catch(() => null);
        if (!Array.isArray(list)) return { list: [], error: 'Produkcja nie oddała listy Pozycji.' };
        return { list, stale: res.headers.has('X-Wideo-Stale') };
      })
      .catch(() => ({ list: [], error: 'Pomocnik nie odpowiada.' }))
      .then(setRecords);
  }, []);
  const catalogue = useMemo(() => {
    const fetched = records.list.flatMap((r) => poseFromRecord(r) ?? []);
    return fetched.length ? fetched : POSES;
  }, [records]);
  const posesById = useMemo(() => new Map(catalogue.map((p) => [p.id, p])), [catalogue]);
  const poseOf = usePoseOf(posesById);

  const player = useClipPlayer();
  const video = useLocalFilm(useCallback((slug) => posesById.get(slug) ?? null, [posesById]), player);
  const { film, analysis, span, track, job } = video;
  const [scenery] = useState(() => normalizeScenery(read(SCENERY_KEY)));
  // Na komputerze szuflada startuje otwarta, na tablecie zamknięta; nowy film ją zamyka.
  const [drawer, setDrawer] = useState(() => window.matchMedia('(min-width: 1200px)').matches);
  const [link, setLink] = useState('');
  const add = (open) => (value) => {
    setDrawer(false);
    open(value);
  };

  const note = JOB_NOTE[job?.state]?.(job);
  const status = note ?? film?.name ?? '';
  const stage = job?.state === 'error' ? job.error : (note ?? (analysis?.draft ? 'Szkic gotowy.' : 'Film gotowy: zaznacz odcinki.'));
  const notes = healthNotes(health);
  if (records.error) notes.push(`Pozycje z wbudowanego katalogu: ${records.error}`);

  // Gotowy szkic: Tor leci w czasie filmu (zegar prowadzi `FilmPane`), Pozycja odcinka stoi w miejscu.
  const base = analysis?.spans?.[0]?.base ?? catalogue[0];
  const shown = span?.pose ?? base;
  const flyer = track
    ? { clip: track.clip, offset: ORIGIN, dt: 0, pose: base, shaped: shown, poseOf: (c, i) => poseOf(c, i, base) }
    : { clip: STILL, offset: ORIGIN, dt: 0, pose: shown, shaped: shown, poseOf: () => shown };

  return (
    <div className="wapp">
      <header className="wapp__top">
        <div className="wapp__brand">
          <span className="wapp__eyebrow">Made4 · lokalnie</span>
          <h1 className="wapp__title">Wideo</h1>
        </div>
        <button type="button" className="btn btn--sm" aria-expanded={drawer} aria-controls="kolejka" onClick={() => setDrawer((o) => !o)}>
          Kolejka · {film || job ? 1 : 0}
        </button>
        {job?.state === 'error' ? (
          <span className="wapp__run wapp__run--error" role="alert">
            {job.error}
          </span>
        ) : (
          <span className="wapp__run" role="status">
            {status}
          </span>
        )}
        <div className="wapp__status">
          {health && !health.error && (
            <>
              <span className="wapp__pill">
                <i className={health.sam ? 'wapp__dot' : 'wapp__dot wapp__dot--warn'} />
                {health.sam ? 'SAM 3D Body' : 'Bez SAM 3D Body'}
              </span>
              <span className="wapp__pill">
                <i className={health.key ? 'wapp__dot' : 'wapp__dot wapp__dot--warn'} />
                {health.key ? `Klucz · ${health.api ?? 'brak adresu'}` : 'Bez klucza'}
              </span>
            </>
          )}
          {records.stale && <span className="wapp__pill">Pozycje z kopii offline</span>}
          {!records.pending && catalogue === POSES && <span className="wapp__pill">Pozycje wbudowane</span>}
        </div>
      </header>

      <main className="wapp__viewer">
        {!film ? (
          <p className="wapp__empty">{job ? status : 'Dodaj film w kolejce: link z Instagrama albo YouTube, albo plik z dysku.'}</p>
        ) : (
          <div className={`scene-wrap wapp__stage ${analysis?.spans ? 'scene-wrap--film' : 'wapp__stage--alone'}`}>
            <FilmPane video={video} still="Awatar · poza odcinkami" />
            {analysis?.spans && (
              <Canvas
                className="scene-canvas"
                shadows
                dpr={[1, 2]}
                camera={{ position: VIEWS.free.position, fov: DEFAULT_FOV, near: 0.1, far: 100 }}
                gl={{ antialias: true, powerPreference: 'high-performance' }}
              >
                <Scene
                  flyers={[flyer]}
                  avatars={AVATARS}
                  activeFlyer={0}
                  onFlyerSelect={noop}
                  selectedByFlyer={[0]}
                  onWaypointSelect={noop}
                  onWaypointMove={noop}
                  onAim={noop}
                  view={track ? 'film' : 'video'}
                  eye={track?.eye ?? null}
                  filmOverlay={track?.eye && video.overlay ? video.element.current : null}
                  showShell
                  player={player}
                  handles={false}
                  pathEditable={false}
                  showPath={Boolean(track)}
                  scenery={scenery}
                />
              </Canvas>
            )}
          </div>
        )}
      </main>

      <div className="wapp__settings">
        {film && <Segments video={video} poses={catalogue} current={video.segments.at(-1)?.label} />}
        {analysis?.error && (
          <p className="panel__note panel__note--warn" role="alert">
            {analysis.error}
          </p>
        )}
      </div>

      {drawer && (
        <>
          <div className="wapp__scrim" onClick={() => setDrawer(false)} />
          <aside className="wapp__drawer" id="kolejka" aria-label="Kolejka">
            <div className="wapp__queuehead">
              <h2 className="tuner__colname">Kolejka</h2>
              <button type="button" className="btn btn--sm" aria-label="Zamknij kolejkę" onClick={() => setDrawer(false)}>
                ×
              </button>
            </div>
            <form
              className="filerow"
              onSubmit={(e) => {
                e.preventDefault();
                add(video.openLink)(link);
              }}
            >
              <input
                type="url"
                className="input input--sm"
                placeholder="Link z Instagrama albo YouTube"
                aria-label="Link do filmu"
                value={link}
                onChange={(e) => setLink(e.target.value)}
              />
              <label className="btn btn--sm">
                Plik…
                <input type="file" accept="video/*" hidden onChange={pick(add(video.openFilm))} />
              </label>
              <button type="submit" className="btn btn--sm btn--primary" disabled={!link.trim() || video.busy}>
                Dodaj
              </button>
            </form>
            <p className="panel__note">Film zostaje na tym komputerze.</p>
            {(film || job) && (
              <div className="wapp__job">
                <b>{film?.name ?? link}</b>
                <span className="panel__note">{stage}</span>
              </div>
            )}
            {notes.map((note) => (
              <p key={note} className="panel__note panel__note--warn">
                {note}
              </p>
            ))}
          </aside>
        </>
      )}
    </div>
  );
}
