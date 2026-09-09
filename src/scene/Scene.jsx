import { Suspense, useState } from 'react';
import { Chamber } from './Chamber.jsx';
import { FlyerProxy } from './FlyerProxy.jsx';
import { Flyer } from './Flyer.jsx';
import { PoseHandles } from './PoseHandles.jsx';
import { CameraRig } from './CameraRig.jsx';
import { CHAMBER } from './dimensions.js';

/**
 * Zawartość <Canvas>. Światło jest celowo proste: jeden kierunkowy z cieniem
 * plus wypełnienie. Styl graficzny tunelu (Q27 w vaulcie) to osobny temat —
 * tu chodzi tylko o czytelną bryłę i poprawne proporcje.
 */
export function Scene({
  pose,
  view,
  showShell,
  showCompetition = false,
  wind = 0,
  travelAxis = 'none',
  travelAmplitude = 0.6,
  travelPeriod = 4,
  handles = true,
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
      <Suspense fallback={<FlyerProxy pose={pose} />}>
        <Flyer
          pose={pose}
          wind={wind}
          travelAxis={travelAxis}
          travelAmplitude={travelAmplitude}
          travelPeriod={travelPeriod}
          onBones={setBones}
        />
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
      {handles && travelAxis === 'none' && wind === 0 && (
        <PoseHandles
          pose={pose}
          bones={bones}
          symmetric={symmetric}
          onAim={onAim}
          onGestureStart={onGestureStart}
          onGestureEnd={onGestureEnd}
        />
      )}

      <CameraRig view={view} />
    </>
  );
}
