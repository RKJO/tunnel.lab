import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Scenery } from './Scenery.jsx';
import { TunnelParts } from './TunnelScenery.jsx';
import { DEFAULT_SCENERY, leadSpeed, loadKey } from './sky.js';
import { Airflow, CalmAir } from './Airflow.jsx';
import { Flyer } from './Flyer.jsx';
import { PoseHandles } from './PoseHandles.jsx';
import { PartMarker } from './PartMarker.jsx';
import { partAt, watchPress } from './bodyParts.js';
import { BodyAxes } from './BodyAxes.jsx';
import { FlightPath } from './FlightPath.jsx';
import { dragModeFor } from './pathDrag.js';
import { CameraRig } from './CameraRig.jsx';
import { eyeAt } from './filmEye.js';
import { FilmOverlay } from './FilmOverlay.jsx';
import { StepRotateRing } from './StepRotateRing.jsx';
import { sampleClip, clipDuration, timeNearPoint } from '../anim/clip.js';
import { HOLD, clockBounds, stepClock } from './clock.js';
import { DrawingLayer } from './DrawingLayer.jsx';
import { END, EXIT, cameraAt, exitTables, flyerAt, rateOf } from './skok.js';
import { SETTLE_FRAMES, sceneReady } from '../ui/loading.js';

/**
 * Kolory torów lotu, po jednym na flyera — z palety już użytej w komorze
 * (akcent tunelu, linie zawodnicze), a nie nowo wymyślone barwy.
 */
export const FLYER_COLORS = ['#EF3B24', '#3b82f6', '#35d07f', '#F5C518'];

/**
 * Zawartość <Canvas>. Świat dookoła (tło, światło, komora albo niebo) to
 * `<Scenery>` — tu są flyerzy, ich tory, uchwyty i kamera.
 *
 * `flyers[i]` niesie WSZYSTKO, co potrzebne do pokazania i pozowania jednego
 * flyera: `clip` (lokalny wzgledem `offset`, patrz `clip.js`), `pose`
 * (sylwetka zastępcza — jak dawniej `pose`), `shaped` (sylwetka strojona —
 * jak dawniej `shaped`), `poseOf` (rezolwer zwiazany z WLASNYM fallbackiem
 * tego flyera) i `offset` (miejsce w szyku formacji, `src/scene/formations.js`).
 */
export function Scene({
  flyers,
  activeFlyer,
  onFlyerSelect,
  // Klik w część ciała flyera (Laboratorium); bez niego naciśnięcie sylwetki tylko wybiera flyera.
  onBodyPick = null,
  bodyPart = null,
  focus = null,
  selectedByFlyer,
  // Waypointy zaznaczone naraz na Torze aktywnego flyera i ten Tor sprzed wygładzenia (`FlightPath`).
  picked = null,
  ghost = null,
  onWaypointSelect,
  onWaypointMove,
  onAim,
  view,
  viewChosen = 0,
  // Kamera filmu z Toru zrobionego z filmu (`filmEye.js`): w kadrze `film` studio patrzy przez nią.
  eye = null,
  // Element <video> filmu do nałożenia na scenę widzianą przez kamerę filmu (`FilmOverlay`), albo null.
  filmOverlay = null,
  showShell,
  showCompetition = false,
  showAir = false,
  wind = { nawiew: 0, turbulencja: 0 },
  player,
  follow = false,
  turns = null,
  handles = true,
  // Partia suwaków rozwinięta w kroku „Pozycja ciała" (`null` = żadna) — bez niej uchwytów nie ma.
  handlesPart = null,
  // Osie X/Y/Z suwaków „Ciała" przy miednicy aktywnego flyera — gdy rozwinięta jest partia „Ciało".
  bodyAxes = false,
  showPath = true,
  onGestureStart,
  onGestureEnd,
  onGrab,
  // Widok Sekwencji (A2, C1): sama linia bez uchwytów, klik w tor przewija czas.
  pathEditable = true,
  onPathPick = null,
  ring = null,
  // Sceneria (spec 2026-10-07): Tunel albo Niebo; `lite` = telefon (lżejszy poziom Nieba).
  scenery = DEFAULT_SCENERY,
  lite = false,
  // Obrys flyera w filmie „jak z kamery” (`rimLight.js`); w Niebie nie działa, bo tło jest jasne.
  rim = false,
  // Ekran wczytywania (`SceneLoader` w `Stage`): `linkPending` = rekord z linku jeszcze nie zastosowany (App),
  // `revealed` = `Stage` zdjął ekran, `onComplete(true|false)` = scena kompletna i narysowana albo już nie (niżej).
  linkPending = false,
  revealed = false,
  onComplete,
  // Model per miejsce w szyku (avatars.js) — wybór z zakładki Szyk, stan w App.
  avatars = [],
  // Kask Czarnego i Czerwonego (avatars.js, `HELMETS`); bez propsa domyślny.
  helmet,
  // „Jak działa tunel” (publiczny player): `{ selected, onPick }` numerów części na przekroju albo `null`.
  tunnelParts = null,
  // Wejście w Niebo z samolotu (`skok.js`): numer ujęcia albo 0; `onJumpEnd` po ostatniej klatce albo gdy samolot się nie wczytał.
  jump = 0,
  onJumpEnd,
  // Rysunki instruktora na klatkach lotu (`useDrawing`) i płótno, na którym je widać (`Stage`).
  draw = null,
  ink = null,
}) {
  // Kości modeli, gdy się już wczytają — po jednym wpisie na flyera, tak jak
  // dawniej jeden `bones` dla jedynego flyera. Dopóki wpis jest `null`, uchwyty
  // tego flyera wracają na rig.
  const [bonesByFlyer, setBonesByFlyer] = useState([]);
  const setBonesFor = useCallback((i, bones) => {
    setBonesByFlyer((arr) => {
      const next = arr.slice();
      next[i] = bones;
      return next;
    });
  }, []);

  // Ostatni wczytany awatar każdego flyera: przy przełączaniu stoi na scenie,
  // póki nowy model się ładuje.
  const [shownAvatars, setShownAvatars] = useState([]);
  const setShownFor = useCallback((i, avatar) => {
    setShownAvatars((arr) => {
      if (arr[i] === avatar) return arr;
      const next = arr.slice();
      next[i] = avatar;
      return next;
    });
  }, []);

  /*
   * Gotowość do pokazania (ekran wczytywania): sceneria, prawdziwy model każdego flyera i rekord z linku.
   * Dopiero po `SETTLE_FRAMES` klatkach narysowanych w tym stanie scena jest „kompletna" — kompilacja
   * shaderów i pierwszy rysunek modeli dzieją się pod ekranem. Raportujemy w klatce, nie w efekcie: zmiana
   * gotowości w obrębie jednej klatki (flyer z modelem już w cache) nie mignie ekranem.
   */
  const [skyDone, setSkyDone] = useState(false);
  const [planeFor, setPlaneFor] = useState(0);
  const onPlane = useCallback((id, ok) => (ok ? setPlaneFor(id) : onJumpEnd?.()), [onJumpEnd]);
  const ready = sceneReady({
    sceneryDone: loadKey(scenery) === 'tunnel' || (skyDone && (!jump || planeFor === jump)),
    flyers: flyers.length,
    shown: shownAvatars,
    linkPending,
  });
  const settled = useRef({ frames: 0, kind: loadKey(scenery) });
  useFrame(() => {
    const s = settled.current;
    // Nowa sceneria liczy klatki od zera, także gdy jest gotowa od razu (Niebo z cache): `Stage` zaczął wtedy epizod
    // i czeka na ten raport.
    if (s.kind !== loadKey(scenery)) Object.assign(s, { frames: 0, kind: loadKey(scenery) });
    s.frames = ready ? s.frames + 1 : 0;
    // Wobec stanu `Stage`, nie własnego poprzedniego raportu: przełączenia scenerii szybsze niż klatka zmieniają go
    // bez wiedzy sceny. Zasłania tylko brak gotowości — samo odliczanie po powrocie do Tunelu nie mignie ekranem.
    if (!revealed && s.frames > SETTLE_FRAMES) onComplete?.(true);
    else if (revealed && !ready) onComplete?.(false);
  });

  // Uchwyty — i pozowania, i toru — mają sens tylko na nieruchomej postaci.
  // Przy odtwarzaniu i drganiach flyerzy wędrują, więc łapanie ich byłoby
  // strzelaniem do ruchomego celu.
  const still = !player.playing && wind.nawiew === 0;

  /*
   * Zegar DRGAŃ: z torem — czas playera (pauza = prawdziwa stopklatka,
   * zwolnione tempo spowalnia też drgania, scrub jest deterministyczny);
   * bez toru — zegar ścienny, żeby model w edytorze poz dalej żył.
   * GLOBALNIE dla formacji, nie per flyer: stopklatka ma mrozić wszystkich
   * naraz, a nie zostawiać drgających statystów obok zamrożonego solisty.
   */
  const windFollowsTrack = flyers.some((f) => clipDuration(f.clip) > 0);

  /*
   * Ujęcie wejścia trzyma jeden obiekt, czytany w klatkach przez flyera, kamerę, samolot i Niebo. `end` = próbka, od której
   * ruszy Tor. Zmiana Toru w trakcie ujęcia kończy je: Skydiver leciałby do miejsca, którego już nie ma.
   */
  const entry = useMemo(() => {
    if (!jump) return null;
    const lead = flyers[0];
    const sampleAt = (later) => sampleClip(lead.clip, player.time.current + later - (lead.dt ?? 0), lead.pose, { poseOf: lead.poseOf });
    const end = sampleAt(0);
    // Stojący Tor (pauza, sama Pozycja) nie ma rozbiegu.
    if (player.flags.current.playing && clipDuration(lead.clip) > 0) end.rate = rateOf(end, sampleAt(0.02), 0.02 / player.flags.current.speed);
    return {
      id: jump,
      T: 0,
      clip: lead.clip,
      end,
      from: new THREE.Vector3(end.at.x + lead.offset.x, end.at.y, end.at.z + lead.offset.z),
      tables: exitTables(leadSpeed(lead)(player.time.current)),
      clock: { current: player.time.current - END },
      wind: { nawiew: 0.15, turbulencja: 0.5 },
    };
    // Tylko nowe ujęcie liczy to od nowa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump]);
  const moved = Boolean(entry) && (flyers.length !== 1 || flyers[0].clip !== entry.clip);
  useEffect(() => {
    if (moved) onJumpEnd?.();
  }, [moved, onJumpEnd]);
  // Zrzuty i strojenie: `tunnelJump(5.6)` w konsoli zatrzymuje ujęcie na tej sekundzie, `tunnelJump()` puszcza je dalej.
  useEffect(() => {
    if (!entry) return undefined;
    window.tunnelJump = (T) => Object.assign(entry, { held: T !== undefined, T: T ?? entry.T }).T;
    return () => delete window.tunnelJump;
  }, [entry]);
  const entryCamera = useCallback((frame, aspect, out) => cameraAt(Math.min(entry.T, END), frame, entry.from, aspect, out), [entry]);

  /*
   * Zegar toru — WSPÓLNY dla całej formacji (jeden odtwarzacz, jeden czas).
   * Granice liczą się z NAJDŁUŻSZEGO klipu: krótszy klip po prostu zamraża się
   * na ostatnim waypoincie (tak robi już `locate` dla klipu otwartego), więc
   * flyerzy o różnej długości toru nie muszą się zgadzać co do waypointu — to
   * konwencja autorska, nie coś, co silnik musi wymuszać na tym etapie.
   */
  useFrame((_, delta) => {
    // Tor czeka, aż Skydiver wyjdzie z samolotu. Krok przycięty, żeby zacięcie nie przeskoczyło odskoku.
    if (entry && entry.T < END) {
      if (!revealed || planeFor !== entry.id) return;
      if (!entry.held) entry.T += Math.min(delta, 0.1);
      const left = END - entry.T;
      entry.clock.current = player.time.current - Math.max(0, left);
      const tau = entry.T - EXIT;
      // Podmuch przy wyjściu szarpie ciałem przez sekundę, potem zostaje spokojne balansowanie. Szybki trzepot (`turbulencja`) ciągnięty
      // przez całe spadanie wyglądał jak drżenie.
      const blast = THREE.MathUtils.smoothstep(tau, 0, 0.3) * (1 - THREE.MathUtils.smoothstep(tau, 0.3, 1.5));
      const settle = THREE.MathUtils.smoothstep(tau, 1, 5.8);
      entry.wind.nawiew = left <= 0 ? wind.nawiew : THREE.MathUtils.lerp(0.15 + 0.2 * THREE.MathUtils.smoothstep(tau, 0, 1), wind.nawiew, settle) + 0.25 * blast;
      entry.wind.turbulencja = THREE.MathUtils.lerp(0.5 * blast, wind.turbulencja ?? 0, settle);
      if (left <= 0) onJumpEnd?.();
      return;
    }
    const { playing, loop, speed } = player.flags.current;
    if (!playing) return;

    const { start, duration } = clockBounds(flyers);
    if (duration <= 0) return;

    const hold = player.hold.current;
    if (hold.left > 0) {
      hold.left -= delta;
      return;
    }
    const next = stepClock({ time: player.time.current, step: delta * speed, start, duration, loop, stops: hold.stops });
    player.time.current = next.time;
    if (next.hold) hold.left = HOLD;
    if (next.end) player.stop();
  });

  /*
   * Próbka liczy się RAZ na klatkę, PER FLYER: Flyer, PoseHandles i CameraRig
   * (dla aktywnego) wołają `sampleFlyer(i)` niezależnie w swoich `useFrame`.
   * Wynik jest niemutowalny dla odbiorców, więc ta sama migawka może iść do
   * wszystkich troje. Jedna tablica cache'y zamiast jednego rekordu — bo
   * flyerów jest teraz N, a nie jeden.
   */
  const press = useRef(null);
  // Strugi powietrza: nie w Niebie, nie w Przekroju i nie przy wejściu flyera.
  const air = showAir && !entry && scenery.kind === 'tunnel' && scenery.hall !== 'section';
  const places = useRef([]);
  const lastSample = useRef([]);
  const sampleFlyer = useCallback(
    (i) => {
      const f = flyers[i];
      // Każdy flyer gra swój Tor przesunięty o `dt` (C3) — P#2 w chwili t+dt jest tam,
      // gdzie P#1 w chwili t, jeśli leci za liderem.
      const time = player.time.current - (f.dt ?? 0);
      const last = lastSample.current[i];
      if (
        last &&
        last.time === time &&
        last.clip === f.clip &&
        last.pose === f.pose &&
        last.poseOf === f.poseOf
      ) {
        return last.value;
      }
      const value = sampleClip(f.clip, time, f.pose, { poseOf: f.poseOf });
      lastSample.current[i] = { time, clip: f.clip, pose: f.pose, poseOf: f.poseOf, value };
      return value;
    },
    [flyers, player]
  );

  /*
   * Kamera śledzi AKTYWNEGO flyera, w jego układzie ŚWIATA — `sampleFlyer`
   * oddaje pozycję lokalną (względem `offset`), a `CameraRig` nie wie nic
   * o formacjach, więc przesunięcie dokładamy tutaj, raz.
   */
  // Kamera filmu w chwili zegara toru, czyli w chwili filmu (zakładka „Wideo" prowadzi zegar filmem).
  const eyeSample = useCallback((out) => eyeAt(eye, player.time.current, out), [eye, player]);

  const followSample = useCallback(() => {
    const local = sampleFlyer(activeFlyer);
    const off = flyers[activeFlyer]?.offset ?? { x: 0, z: 0 };
    return { ...local, at: { x: local.at.x + off.x, y: local.at.y, z: local.at.z + off.z } };
  }, [sampleFlyer, activeFlyer, flyers]);

  return (
    <>
      <Scenery
        scenery={scenery}
        showShell={showShell}
        showCompetition={showCompetition}
        flyers={flyers}
        player={player}
        lite={lite}
        onSkyDone={setSkyDone}
        entry={entry}
        onPlane={onPlane}
      />
      {tunnelParts && scenery.kind === 'tunnel' && scenery.hall === 'section' && <TunnelParts {...tunnelParts} />}

      {air && (
        <CalmAir places={places} flyers={flyers} clock={windFollowsTrack ? player.time : null} />
      )}

      {flyers.map((f, i) => {
        const sample = () => (entry ? flyerAt(entry.T, entry.tables, entry.end) : sampleFlyer(i));
        const flyerProps = {
          sample,
          wind: entry ? entry.wind : wind,
          seed: i,
          helmet,
          // Szybka kasku odbija otoczenie sceny; własne studio dostaje tylko w scenach bez mapy otoczenia.
          sky: loadKey(scenery) !== 'tunnel',
          rim: rim && scenery.kind !== 'sky',
          windClock: entry ? entry.clock : windFollowsTrack ? player.time : null,
          playFlags: player.flags,
          exporting: player.exporting,
          onBones: (bones) => setBonesFor(i, bones),
          place: (places.current[i] ??= new THREE.Vector3()),
        };
        return (
          <group
            key={i}
            position={[f.offset.x, 0, f.offset.z]}
            /*
             * Klik w sylwetkę zaznacza flyera do edycji. Tor i uchwyty poniżej
             * mają WŁASNE `onPointerDown` i wołają `e.stopPropagation()`, więc
             * ten uchwyt na grupie łapie wyłącznie kliknięcia w model (ciało
             * flyera) — kliknięcia w tor/uchwyt zaznaczają siebie same, patrz
             * ich `onSelect`/`onMove`/`onAim` niżej.
             *
             * W Laboratorium wybiera dopiero klik, i to od razu część ciała: naciśnięcie, z którego zrobił
             * się obrót sceny, nie zaznacza niczego.
             */
            onPointerDown={(e) => {
              if (onBodyPick) press.current = watchPress(e);
              else onFlyerSelect(i);
            }}
            onClick={(e) => {
              if (!onBodyPick || !press.current?.still || !bonesByFlyer[i]) return;
              if (e.object.isLineSegments2) return onFlyerSelect(i); // linia Toru wybiera samego flyera
              // Punkt Toru albo uchwyt (siatka z własnym zdarzeniem) wygrywa także wewnątrz sylwetki.
              if (e.intersections.some((hit) => hit.eventObject === hit.object)) return;
              press.current = null;
              e.stopPropagation(); // przy dwóch flyerach w jednej linii wygrywa bliższy
              onBodyPick(i, partAt(bonesByFlyer[i], e.point), e.point.toArray());
            }}
          >
            {/*
              Fallback Suspense: przy przełączaniu awatara — poprzedni model
              (już w cache useGLTF, więc nie zawiesza się drugi raz); przy
              pierwszym wczytaniu — nic, bo scenę zakrywa wtedy ekran wczytywania
              (`SceneLoader`).
            */}
            <Suspense fallback={shownAvatars[i] ? <Flyer {...flyerProps} avatar={shownAvatars[i]} /> : null}>
              <Flyer {...flyerProps} avatar={avatars[i]} onReady={(a) => setShownFor(i, a)} />
            </Suspense>

            {air && (
              <Airflow
                flyer={f}
                seed={i}
                wind={wind}
                clock={windFollowsTrack ? player.time : null}
                place={flyerProps.place}
                exporting={player.exporting}
                share={flyers.length}
                lite={lite}
              />
            )}

            {showPath && !entry && (
              <FlightPath
                clip={f.clip}
                selected={Math.min(selectedByFlyer[i] ?? 0, f.clip.waypoints.length - 1)}
                {...(i === activeFlyer && picked && { picked, ghost, turns })}
                editable={still && pathEditable}
                handles={pathEditable}
                dragMode={dragModeFor(view)}
                onLinePick={
                  onPathPick
                    ? (p) =>
                        onPathPick(
                          i,
                          timeNearPoint(f.clip, { x: p.x - f.offset.x, y: p.y, z: p.z - f.offset.z }) + (f.dt ?? 0)
                        )
                    : null
                }
                lineColor={FLYER_COLORS[i % FLYER_COLORS.length]}
                showLabels={i === activeFlyer}
                onSelect={(k, how) => {
                  onFlyerSelect(i);
                  onWaypointSelect(i, k, how);
                }}
                onMove={(k, at) => {
                  // Klikniecie juz-zaznaczonego waypointu od razu zaczyna
                  // przeciaganie (patrz FlightPath.jsx), bez wywolania
                  // `onSelect` — stad zaznaczenie flyera i tutaj, na wszelki
                  // wypadek, gdyby to nie byl jeszcze flyer aktywny.
                  onFlyerSelect(i);
                  onWaypointMove(i, k, at);
                }}
                onGestureStart={() => {
                  onGestureStart?.();
                  onGrab?.('waypoint');
                }}
                onGestureEnd={onGestureEnd}
              />
            )}

            {bodyAxes && i === activeFlyer && <BodyAxes sample={sample} />}

            {handles && handlesPart && still && (
              <PoseHandles
                pose={f.shaped}
                part={handlesPart}
                sample={sample}
                bones={bonesByFlyer[i] ?? null}
                onAim={(group, side, angles) => {
                  onFlyerSelect(i);
                  onAim(i, group, side, angles);
                }}
                onGestureStart={() => {
                  onGestureStart?.();
                  onGrab?.('body');
                }}
                onGestureEnd={onGestureEnd}
              />
            )}
          </group>
        );
      })}

      {bodyPart && bonesByFlyer[activeFlyer] && <PartMarker bones={bonesByFlyer[activeFlyer]} part={bodyPart} />}

      {ring && <StepRotateRing {...ring} />}

      {filmOverlay && eye && view === 'film' && <FilmOverlay element={filmOverlay} eye={eyeSample} />}

      <CameraRig
        view={view}
        chosen={viewChosen}
        focus={focus}
        shot={draw?.shot}
        eye={eye && view === 'film' ? eyeSample : null}
        entry={entry ? entryCamera : null}
        follow={follow}
        sample={followSample}
        scenery={scenery.kind === 'sky' ? 'sky' : scenery.hall}
        section={scenery.kind === 'tunnel' && scenery.hall === 'section'}
      />

      {draw && <DrawingLayer draw={draw} ink={ink} flyers={flyers} bones={bonesByFlyer} sample={sampleFlyer} player={player} />}
    </>
  );
}
