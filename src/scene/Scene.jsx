import { Suspense, useCallback, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Chamber } from './Chamber.jsx';
import { FlyerProxy } from './FlyerProxy.jsx';
import { Flyer } from './Flyer.jsx';
import { PoseHandles } from './PoseHandles.jsx';
import { FlightPath } from './FlightPath.jsx';
import { CameraRig } from './CameraRig.jsx';
import { CHAMBER } from './dimensions.js';
import { sampleClip, clipDuration } from '../anim/clip.js';

/**
 * Zawartość <Canvas>. Światło jest celowo proste: jeden kierunkowy z cieniem
 * plus wypełnienie. Styl graficzny tunelu (Q27 w vaulcie) to osobny temat —
 * tu chodzi tylko o czytelną bryłę i poprawne proporcje.
 */
export function Scene({
  pose,
  shaped,
  clip,
  selectedKey = 0,
  onKeySelect,
  onKeyMove,
  view,
  showShell,
  showCompetition = false,
  wind = 0,
  player,
  poseOf,
  follow = false,
  handles = true,
  showPath = true,
  symmetric = true,
  onAim,
  onGestureStart,
  onGestureEnd,
}) {
  // Kości modelu, gdy się już wczyta. Uchwyty pozowania siadają na nich zamiast
  // na rigu referencyjnym — model ma własne proporcje i uchwyt na rigu odjeżdżał
  // od stawu o 7-13 cm. Dopóki jest `null`, uchwyty wracają na rig, czyli na to
  // samo, co rysuje wtedy proteza.
  const [bones, setBones] = useState(null);

  // Uchwyty — i pozowania, i toru — mają sens tylko na nieruchomej postaci.
  // Przy odtwarzaniu i drganiach flyer wędruje, więc łapanie go byłoby
  // strzelaniem do ruchomego celu.
  const still = !player.playing && wind === 0;

  /*
   * Zegar toru. Chodzi tutaj, bo `useFrame` żyje tylko wewnątrz Canvasa,
   * a czas jest w refie — w stanie Reacta znaczyłby re-render całej aplikacji
   * sześćdziesiąt razy na sekundę.
   */
  useFrame((_, delta) => {
    const { playing, loop, speed } = player.flags.current;
    if (!playing) return;

    const start = clip.keys[0].t;
    const duration = clipDuration(clip);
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

  // Jedno źródło pozycji: flyer zawsze próbkuje tor, także po pauzie. Wtedy
  // czas stoi na zaznaczonej klatce, więc przeciąganie uchwytu i odtwarzanie
  // to ten sam mechanizm, a nie dwa tryby z osobnymi ścieżkami.
  /*
   * `pose` jest tu SYLWETKĄ ZASTĘPCZĄ dla klatek bez własnej pozycji, a nie tą,
   * którą się właśnie stroi. To dwie różne role: gdyby wchodziła tu sylwetka
   * układanej klatki, wszystkie pozostałe klatki nosiłyby jej strojenie —
   * zmierzone: łokieć 135° na całym torze zamiast powrotu do 95°. Uchwyty
   * i proteza biorą `shaped`, bo one dotyczą tego, co edytujesz.
   */
  /*
   * Próbka liczy się RAZ na klatkę: Flyer, PoseHandles i CameraRig wołają
   * `sample()` niezależnie w swoich `useFrame`, a pełne `sampleClip` to
   * krzywa, kierunek lotu (dwa dodatkowe punkty toru) i mieszanie pozycji.
   * Wynik jest niemutowalny dla odbiorców (kopiują z niego, nigdy nie piszą),
   * więc ta sama migawka może iść do wszystkich trzech.
   */
  const lastSample = useRef(null);
  const sample = useCallback(() => {
    const time = player.time.current;
    const last = lastSample.current;
    if (last && last.time === time && last.clip === clip && last.pose === pose && last.poseOf === poseOf) {
      return last.value;
    }
    const value = sampleClip(clip, time, pose, { poseOf });
    lastSample.current = { time, clip, pose, poseOf, value };
    return value;
  }, [clip, pose, player, poseOf]);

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

      {/*
        Proteza jest fallbackiem Suspense: model waży ~2,9 MB, a scena ma być
        czytelna od pierwszej klatki. Obie czytają ten sam rekord pozy, więc
        podmiana nie zmienia pokazywanej pozycji — proteza stoi nieruchomo,
        bo ruch ma sens dopiero na docelowej sylwetce.
      */}
      <Suspense fallback={<FlyerProxy pose={shaped} />}>
        <Flyer sample={sample} wind={wind} onBones={setBones} />
      </Suspense>

      {/*
        Uchwyty siedzą na nieruchomej pozie, a nie na animowanym modelu — przy
        przelocie i drganiach model wędruje, więc łapanie go byłoby strzelaniem
        do ruchomego celu. Stąd ukrywanie ich, gdy flyer gdzieś leci.

        Drgania liczą się tak samo jak przelot: uchwyt siedzi na animowanej
        kości, ale kierunek przeciągania wraca do kątów przez orientację ciała
        z NIERUSZONEJ pozy. Przy wietrze te dwa układy się rozjeżdżają i kończyna
        ląduje obok kursora, kołysząc się w rytm drgań.
      */}
      {/* Linia toru i jej piny gasną razem — pin wysokości bez kropek klatek
          nie miałby czego przesuwać. */}
      {showPath && (
        <FlightPath
          clip={clip}
          selected={selectedKey}
          editable={still}
          onSelect={onKeySelect}
          onMove={onKeyMove}
          onGestureStart={onGestureStart}
          onGestureEnd={onGestureEnd}
        />
      )}

      {handles && still && (
        <PoseHandles
          pose={shaped}
          sample={sample}
          bones={bones}
          symmetric={symmetric}
          onAim={onAim}
          onGestureStart={onGestureStart}
          onGestureEnd={onGestureEnd}
        />
      )}

      <CameraRig view={view} follow={follow} sample={sample} />
    </>
  );
}
