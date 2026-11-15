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
import { FilmPane } from '../ui/VideoTab.jsx';
import { useLocalFilm } from './useLocalFilm.js';
import { Segments } from './Segments.jsx';
import { Queue, draftLabel, percent, stage, timeLeft } from './Queue.jsx';
import { FlyerPick } from './FlyerPick.jsx';
import './wideo.css';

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
 * Aplikacja „Wideo” (`npm run wideo`, układ C z makiet 13.11): film na całą szerokość, pod nim ustawienia
 * zlecenia (odcinki, flyer, „Zrób szkic”), kolejka w szufladzie z lewej. Zamknięta szuflada zostawia na swoim
 * przycisku liczący się film i jego postęp; na scenie stoi zlecenie wybrane z kolejki (`video.job`).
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
  const video = useLocalFilm(useCallback((slug) => posesById.get(slug) ?? null, [posesById]), player, !records.pending);
  const { film, analysis, span, track, job, jobs } = video;
  const [scenery] = useState(() => normalizeScenery(read(SCENERY_KEY)));
  // Na komputerze szuflada startuje otwarta, na tablecie zamknięta; film postawiony na scenie ją zamyka.
  const [drawer, setDrawer] = useState(() => window.matchMedia('(min-width: 1200px)').matches);

  // Pasek nad filmem mówi o filmie na scenie; liczący się film (bywa inny) stoi na przycisku kolejki.
  const running = jobs.find((j) => j.position === 0);
  const status = video.pending === 'upload' ? 'Przekazuję film pomocnikowi…' : stage(job ?? { state: video.openId ? 'download' : 'film' }).join(' · ');
  const alert = video.refused ?? (job?.state === 'error' ? job.error : null) ?? video.down;
  const draft = job && draftLabel(job);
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
        <button type="button" className="btn btn--sm wapp__qbtn" aria-expanded={drawer} aria-controls="kolejka" onClick={() => setDrawer((o) => !o)}>
          Kolejka · {jobs.length}
          {running && (
            <span className="wapp__qrun">
              <span className="wapp__qname">
                {running.name} · {percent(running)}
                {running.eta != null && ` · ~${timeLeft(running.eta)}`}
              </span>
              <progress className="wq__prog" value={running.progress ?? 0} />
            </span>
          )}
        </button>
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
        {(film || video.openId || alert) && (
          <div className="wapp__bar">
            <b className="wapp__film">{job?.name ?? film?.name}</b>
            {alert ? (
              <span className="wapp__run wapp__run--error" role="alert">
                {alert}
              </span>
            ) : (
              <span className="wapp__run" role="status">
                {status}
                {job?.eta != null && ` · zostało ok. ${timeLeft(job.eta)}`}
              </span>
            )}
            {draft && <span className={`wapp__draft ${job.draft.kind === 'accurate' ? 'wapp__draft--exact' : ''}`}>{draft}</span>}
          </div>
        )}
        {!film ? (
          <p className="wapp__empty">{video.openId ? status : 'Dodaj film w kolejce: link z Instagrama albo YouTube, albo plik z dysku.'}</p>
        ) : (
          <div className={`scene-wrap wapp__stage ${analysis?.spans ? 'scene-wrap--film' : 'wapp__stage--alone'}`}>
            <FilmPane video={video} still="Awatar · poza odcinkami">
              <FlyerPick video={video} />
            </FilmPane>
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
        {film && <Segments video={video} poses={catalogue} current={video.segments.at(-1)?.label} keyReady={Boolean(health?.key)} />}
        {analysis?.error && (
          <p className="panel__note panel__note--warn" role="alert">
            {analysis.error}
          </p>
        )}
      </div>

      {drawer && (
        <>
          <div className="wapp__scrim" onClick={() => setDrawer(false)} />
          <Queue video={video} notes={notes} onClose={() => setDrawer(false)} />
        </>
      )}
    </div>
  );
}
