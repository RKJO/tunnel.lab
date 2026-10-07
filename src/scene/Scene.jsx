import { Suspense, useCallback, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Chamber } from './Chamber.jsx';
import { FlyerProxy } from './FlyerProxy.jsx';
import { Flyer } from './Flyer.jsx';
import { PoseHandles } from './PoseHandles.jsx';
import { FlightPath } from './FlightPath.jsx';
import { CameraRig } from './CameraRig.jsx';
import { StepRotateRing } from './StepRotateRing.jsx';
import { CHAMBER } from './dimensions.js';
import { sampleClip, clipDuration, timeNearPoint } from '../anim/clip.js';
import { clockBounds } from './clock.js';

/**
 * Kolory torów lotu, po jednym na flyera — z palety już użytej w komorze
 * (akcent tunelu, linie zawodnicze), a nie nowo wymyślone barwy.
 */
export const FLYER_COLORS = ['#EF3B24', '#3b82f6', '#35d07f', '#F5C518'];

/**
 * Zawartość <Canvas>. Światło jest celowo proste: jeden kierunkowy z cieniem
 * plus wypełnienie. Styl graficzny tunelu (Q27 w vaulcie) to osobny temat —
 * tu chodzi tylko o czytelną bryłę i poprawne proporcje.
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
  selectedByFlyer,
  onWaypointSelect,
  onWaypointMove,
  onAim,
  view,
  showShell,
  showCompetition = false,
  wind = { nawiew: 0, turbulencja: 0 },
  player,
  follow = false,
  handles = true,
  showPath = true,
  onGestureStart,
  onGestureEnd,
  onGrab,
  // Widok Sekwencji (A2, C1): sama linia bez uchwytów, klik w tor przewija czas.
  pathEditable = true,
  onPathPick = null,
  ring = null,
}) {
  // Kości modeli, gdy się już wczytają — po jednym wpisie na flyera, tak jak
  // dawniej jeden `bones` dla jedynego flyera. Dopóki wpis jest `null`, uchwyty
  // tego flyera wracają na rig, czyli na to samo, co rysuje wtedy jego proteza.
  const [bonesByFlyer, setBonesByFlyer] = useState([]);
  const setBonesFor = useCallback((i, bones) => {
    setBonesByFlyer((arr) => {
      const next = arr.slice();
      next[i] = bones;
      return next;
    });
  }, []);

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
   * Zegar toru — WSPÓLNY dla całej formacji (jeden odtwarzacz, jeden czas).
   * Granice liczą się z NAJDŁUŻSZEGO klipu: krótszy klip po prostu zamraża się
   * na ostatnim waypoincie (tak robi już `locate` dla klipu otwartego), więc
   * flyerzy o różnej długości toru nie muszą się zgadzać co do waypointu — to
   * konwencja autorska, nie coś, co silnik musi wymuszać na tym etapie.
   */
  useFrame((_, delta) => {
    const { playing, loop, speed } = player.flags.current;
    if (!playing) return;

    const { start, duration } = clockBounds(flyers);
    if (duration <= 0) return;

    const next = player.time.current + delta * speed;
    if (next < start + duration) {
      player.time.current = next;
    } else if (loop) {
      player.time.current = start + ((next - start) % duration);
    } else {
      player.time.current = start + duration;
      player.stop();
    }
  });

  /*
   * Próbka liczy się RAZ na klatkę, PER FLYER: Flyer, PoseHandles i CameraRig
   * (dla aktywnego) wołają `sampleFlyer(i)` niezależnie w swoich `useFrame`.
   * Wynik jest niemutowalny dla odbiorców, więc ta sama migawka może iść do
   * wszystkich troje. Jedna tablica cache'y zamiast jednego rekordu — bo
   * flyerów jest teraz N, a nie jeden.
   */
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
  const followSample = useCallback(() => {
    const local = sampleFlyer(activeFlyer);
    const off = flyers[activeFlyer]?.offset ?? { x: 0, z: 0 };
    return { ...local, at: { x: local.at.x + off.x, y: local.at.y, z: local.at.z + off.z } };
  }, [sampleFlyer, activeFlyer, flyers]);

  return (
    <>
      <color attach="background" args={['#0A0908']} />

      <hemisphereLight args={['#cfd6da', '#1a1512', 0.55]} />
      <directionalLight
        position={[3.5, 8, 4]}
        intensity={2.1}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={20}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
      />
      {/* Wypełnienie od dołu — inaczej brzuch flyera jest czarną plamą */}
      <directionalLight position={[-3, -2, -3]} intensity={0.45} />
      {/* Akcent w barwie marki, żeby metal nie był martwo szary */}
      <pointLight position={[0, 3, -CHAMBER.radius]} intensity={6} color="#EF3B24" distance={9} />

      <Chamber showShell={showShell} showCompetition={showCompetition} />

      {flyers.map((f, i) => {
        const sample = () => sampleFlyer(i);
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
             */
            onPointerDown={() => onFlyerSelect(i)}
          >
            {/*
              Proteza jest fallbackiem Suspense: model waży ~2,9 MB, a scena ma
              być czytelna od pierwszego waypointu. Obie czytają ten sam rekord
              pozy, więc podmiana nie zmienia pokazywanej pozycji.
            */}
            <Suspense fallback={<FlyerProxy pose={f.shaped} />}>
              <Flyer
                sample={sample}
                wind={wind}
                seed={i}
                windClock={windFollowsTrack ? player.time : null}
                playFlags={player.flags}
                exporting={player.exporting}
                onBones={(bones) => setBonesFor(i, bones)}
              />
            </Suspense>

            {showPath && (
              <FlightPath
                clip={f.clip}
                selected={Math.min(selectedByFlyer[i] ?? 0, f.clip.waypoints.length - 1)}
                editable={still && pathEditable}
                handles={pathEditable}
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
                onSelect={(k) => {
                  onFlyerSelect(i);
                  onWaypointSelect(i, k);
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

            {handles && still && (
              <PoseHandles
                pose={f.shaped}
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

      {ring && <StepRotateRing {...ring} />}

      <CameraRig view={view} follow={follow} sample={followSample} />
    </>
  );
}
