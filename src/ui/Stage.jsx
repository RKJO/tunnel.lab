import { useCallback, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from '../scene/Scene.jsx';
import { VIEWS, DEFAULT_FOV } from '../scene/CameraRig.jsx';
import { ExportFrame } from '../scene/ExportFrame.jsx';
import { FORMATS } from '../scene/videoExport.js';
import { SKY_CREDITS, SKY_DPR_MAX } from '../scene/sky.js';
import { Breadcrumbs } from './Breadcrumbs.jsx';
import { CameraStrip } from './CameraStrip.jsx';
import { PlayerBar } from './PlayerBar.jsx';
import { SceneLoader } from './SceneLoader.jsx';
import { nextEpisode, onSceneryChange } from './loading.js';

// Uchwyty edycji w scenie: punkty na kończynach, kropki waypointów i pierścień obrotu kroku.
const NO_HANDLES = { handles: false, pathEditable: false, ring: null };

/**
 * Środek studia — listwa widoku, scena, player i pasek edycji jako jedna całość (układ 2026-10-13,
 * wariant B: biblioteka po lewej, a w środku od góry listwa, scena, player, edycja). Biblioteka
 * i pasek edycji dają się zwinąć; to, co zostaje, wystarcza, żeby obejrzeć i odtworzyć Tor,
 * Figurę albo Sekwencję.
 *
 * `viewOnly` = „tylko podgląd": scena bez uchwytów edycji, a `App` nie podaje `editor`, więc
 * zostaje sam player. Telefon (≤720 px) to po prostu ten tryb — jedna flaga zamiast osobnego
 * układu w CSS, żeby każdy kolejny widok bez edycji (strona dla widza) szedł tą samą drogą.
 *
 * `children` lądują NA scenie, w jej prawym górnym rogu (banery błędów z `App`): nie przesuwają
 * układu i nie zasłaniają żadnej z bocznych kolumn.
 */
export function Stage({ viewOnly = false, cameraProps, sceneProps, playerProps, crumbs, crumbFlyers, exp, three, editor = null, children }) {
  const { scenery } = sceneProps;
  // Ekran wczytywania (`SceneLoader`): `Scene` zgłasza, że jest kompletna i narysowana (modele, Niebo, rekord z linku).
  // Pierwszy epizod zakrywa całe okno, każdy następny (Niebo dociąga teren, nowy flyer czeka na model) tylko scenę.
  const [loader, setLoader] = useState({ complete: false, episode: 0, kind: scenery.kind });
  const onComplete = useCallback((complete) => setLoader((l) => nextEpisode(l, complete)), []);
  if (loader.kind !== scenery.kind) setLoader((l) => onSceneryChange(l, scenery.kind));
  return (
    <div className="stage">
      {/* Przełącznik „Punkty" bez uchwytów byłby kliknięciem donikąd — listwa chowa go w podglądzie. */}
      <CameraStrip {...cameraProps} handles={cameraProps.handles && !viewOnly} viewOnly={viewOnly} />

      <div
        className={exp ? 'scene-wrap scene-wrap--export' : 'scene-wrap'}
        data-scenery={scenery.kind}
        data-hall={scenery.hall}
        data-clouds={String(scenery.clouds)}
      >
        <Breadcrumbs items={crumbs} flyers={crumbFlyers} />
        {scenery.kind === 'sky' && (
          /* Podpis źródeł danych Nieba: krótki wiersz w rogu sceny, pełne brzmienie po rozwinięciu. */
          <details className="scene-credit">
            <summary>Dane terenu: EOX · GUGiK · Copernicus</summary>
            <ul>
              {SKY_CREDITS.map(([what, text, href]) => (
                <li key={what}>
                  {what}:{' '}
                  <a href={href} target="_blank" rel="noreferrer">
                    {text}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
        <SceneLoader
          key={loader.episode}
          label={scenery.kind === 'sky' ? 'Wczytuję niebo…' : 'Wczytuję tunel…'}
          complete={loader.complete}
          scoped={loader.episode > 0}
        />
        <Canvas
          shadows
          // Sufit na 2 — na telefonach z DPR 3 render byłby 2,25x droższy bez
          // widocznego zysku.
          // W Niebie 1,5 także na desktopie: tło to pełnoekranowe tekstury (`SKY_DPR_MAX` w sky.js).
          dpr={scenery.kind === 'sky' ? [1, SKY_DPR_MAX] : [1, 2]}
          // Eksport wideo (D1): w trakcie renderu klatki krokuje `renderVideo` przez `advance`.
          // Prop, nie `setFrameloop` — `Canvas` przy każdym renderze ustawia `frameloop` z propsów.
          frameloop={exp?.job ? 'never' : 'always'}
          onCreated={(state) => {
            three.current = state.get;
          }}
          camera={{ position: VIEWS.free.position, fov: DEFAULT_FOV, near: 0.1, far: 100 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <Scene {...sceneProps} onComplete={onComplete} {...(viewOnly ? NO_HANDLES : null)} />
          {exp && <ExportFrame width={FORMATS[exp.format].width} height={FORMATS[exp.format].height} />}
        </Canvas>
        <div className="warnings">{children}</div>
      </div>

      {/* Player i pasek edycji razem (układ 2026-10-13); w „tylko podgląd" `editor` jest puste i zostaje sam player. */}
      <div className="bottombar">
        <PlayerBar {...playerProps} viewOnly={viewOnly} />
        {editor}
      </div>
    </div>
  );
}
