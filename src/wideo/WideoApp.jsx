import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from '../scene/Scene.jsx';
import { LITE } from '../scene/lite.js';
import { VIEWS, DEFAULT_FOV } from '../scene/CameraRig.jsx';
import { SCENERY_KEY, normalizeScenery } from '../scene/sky.js';
import { DEFAULT_HELMET, HELMET_KEY } from '../scene/avatars.js';
import { emptyClip } from '../anim/clip.js';
import { POSES } from '../poses/index.js';
import { poseFromRecord } from '../data/repo.js';
import { read } from '../data/store.js';
import { useClipPlayer } from '../ui/useClipPlayer.js';
import { usePoseOf } from '../ui/usePoseOf.js';
import { FilmPane } from '../ui/VideoTab.jsx';
import { useLocalFilm } from './useLocalFilm.js';
import { Segments } from './Segments.jsx';
import { Queue, draftLabel, nextStep, percent, stage, timeLeft } from './Queue.jsx';
import { FlyerPick } from './FlyerPick.jsx';
import { ExportFrame } from '../scene/ExportFrame.jsx';
import { Reel } from './Reel.jsx';
import { reelBoxes } from './reel.js';
import { CompareLine, CompareSwitch, Transport } from './Compare.jsx';
import './wideo.css';

const STILL = emptyClip();
const ORIGIN = { x: 0, z: 0 };
const AVATARS = ['tunnel-red']; // odcina się od ciemnej hali
const OVERLAID = ['mannequin']; // na filmie robi się jasny: widać go na każdym kombinezonie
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
 * Gotowy szkic leci na scenie studia (`Scene`), bez biblioteki i bez edytora: jeden flyer, Tor szkicu widziany
 * przez kamerę filmu (linia przez wspólny kadr, obok filmu albo nałożony, `Compare.jsx`) albo Pozycja odcinka.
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

  // Porównanie: Tor z kamerą filmu kładzie awatara dokładnie na flyerze; bez niej zostaje widok obok.
  const [compare, setCompare] = useState('line');
  const [cut, setCut] = useState(50); // gdzie stoi linia, procent szerokości kadru
  const noCamera = track?.eye ? null : track ? 'Szkic bez kamery filmu. Policz go jeszcze raz.' : 'Działa dla szkicu jako Tor.';
  const mode = noCamera || video.picking ? 'side' : compare; // wskazanie flyera wymaga całego filmu, bez awatara na nim
  // Okno rolki; `take` = trwa nagrywanie, scenę krokuje wtedy eksport, na płótnie w rozmiarze z rolki.
  const [reel, setReel] = useState(false);
  const [take, setTake] = useState(null);
  const three = useRef(null);
  // Film otwarty poza szkicem przechodzi raz na jego początek: jest co porównać. Kolejny szkic już go nie rusza.
  const { time, element } = video;
  const met = useRef(null);
  useEffect(() => {
    if (!track || met.current === film) return;
    met.current = film;
    const t = time.current - track.offset;
    if (t >= 0 && t <= track.clip.waypoints.at(-1).t) return;
    time.current = track.offset;
    if (element.current) element.current.currentTime = track.offset;
  }, [track, time, element, film]);
  // Pasek nad filmem mówi o filmie na scenie; liczący się film (bywa inny) stoi na przycisku kolejki.
  const running = jobs.find((j) => j.position === 0);
  const status = video.pending === 'upload' ? 'Przekazuję film pomocnikowi…' : stage(job ?? { state: video.openId ? 'download' : 'film' }).join(' · ');
  const alert = video.refused ?? (job?.state === 'error' ? `${job.error} ${nextStep(job)}` : null) ?? video.down;
  const draft = job && draftLabel(job);
  const notes = healthNotes(health);
  if (records.error) notes.push(`Pozycje z wbudowanego katalogu: ${records.error}`);

  const box = take && reelBoxes(mode, track.eye.aspect).avatar;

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
            {analysis?.spans && <CompareSwitch mode={mode} onMode={setCompare} reason={noCamera} />}
            {analysis?.spans && (
              <button type="button" className="btn btn--sm" disabled={Boolean(noCamera || take) || video.picking} title={noCamera ?? undefined} onClick={() => setReel(true)}>
                Rolka 9:16
              </button>
            )}
          </div>
        )}
        {!film ? (
          <p className="wapp__empty">{video.openId ? status : 'Dodaj film w kolejce: link z Instagrama albo YouTube, albo plik z dysku.'}</p>
        ) : (
          <div
            className={`scene-wrap wapp__stage ${!analysis?.spans ? 'wapp__stage--alone' : mode === 'side' ? 'scene-wrap--film' : `wapp__stage--${mode}`}`}
            style={mode === 'side' ? undefined : { '--film': track.eye.aspect, '--cut': `${cut}%` }}
          >
            <FilmPane video={video} still="Awatar · poza odcinkami" bare>
              <FlyerPick video={video} />
            </FilmPane>
            {analysis?.spans && (
              <Canvas
                className="scene-canvas"
                frameloop={take ? 'never' : 'always'}
                onCreated={(state) => (three.current = state.get)}
                shadows={!LITE}
                dpr={LITE ? 0.5 : [1, 2]}
                camera={{ position: VIEWS.free.position, fov: DEFAULT_FOV, near: 0.1, far: 100 }}
                gl={{ antialias: !LITE, powerPreference: 'high-performance' }}
              >
                <Scene
                  flyers={[flyer]}
                  avatars={mode === 'over' ? OVERLAID : AVATARS}
                  helmet={read(HELMET_KEY, DEFAULT_HELMET)}
                  activeFlyer={0}
                  onFlyerSelect={noop}
                  selectedByFlyer={[0]}
                  onWaypointSelect={noop}
                  onWaypointMove={noop}
                  onAim={noop}
                  view={track ? 'film' : 'video'}
                  eye={track?.eye ?? null}
                  showShell={mode !== 'over'}
                  player={player}
                  handles={false}
                  pathEditable={false}
                  showPath={Boolean(track) && mode === 'side'}
                  scenery={mode === 'over' ? { ...scenery, hall: 'none' } : scenery}
                />
                {take && <ExportFrame width={box.w} height={box.h} />}
              </Canvas>
            )}
            {mode === 'line' && <CompareLine at={cut} onAt={setCut} />}
          </div>
        )}
        {film && <Transport video={video} />}
      </main>

      <div className="wapp__settings">
        {film && <Segments video={video} poses={catalogue} current={video.segments.at(-1)?.label} keyReady={Boolean(health?.key)} />}
        {analysis?.error && (
          <p className="panel__note panel__note--warn" role="alert">
            {analysis.error}
          </p>
        )}
      </div>

      {reel && track?.eye && (
        <Reel video={video} player={player} three={three} mode={mode} cut={cut} take={take} onTake={setTake} onClose={() => setReel(false)} />
      )}

      {drawer && (
        <>
          <div className="wapp__scrim" onClick={() => setDrawer(false)} />
          <Queue video={video} notes={notes} onClose={() => setDrawer(false)} />
        </>
      )}
    </div>
  );
}
