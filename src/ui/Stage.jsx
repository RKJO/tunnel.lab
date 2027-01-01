import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from '../scene/Scene.jsx';
import { VIEWS, DEFAULT_FOV } from '../scene/CameraRig.jsx';
import { ExportFrame } from '../scene/ExportFrame.jsx';
import { LabFrame } from '../scene/LabFrame.jsx';
import { FORMATS, PHOTO_FORMATS } from '../scene/videoExport.js';
import { loadKey, SKY_CREDITS, SKY_DPR_MAX } from '../scene/sky.js';
import { clockBounds } from '../scene/clock.js';
import { LITE } from '../scene/lite.js';
import { Breadcrumbs } from './Breadcrumbs.jsx';
import { ViewerShell } from './ViewerShell.jsx';
import { CameraStrip } from './CameraStrip.jsx';
import { PlayerBar } from './PlayerBar.jsx';
import { DirectionPlan } from './DirectionPlan.jsx';
import { DrawDock } from './DrawTools.jsx';
import { SkipJump } from './SkipJump.jsx';
import { SceneLoader } from './SceneLoader.jsx';
import { nextEpisode, onSceneryChange } from './loading.js';
import { t } from '../i18n.js';

/*
 * R3F zwalnia siatki i materiały po odmontowanych elementach dopiero „w bezczynności” (`unstable_IdlePriority`), a u nas ta kolejka nie rusza
 * wcale: po każdym przełączeniu scenerii zostawało w karcie graficznej ok. 30 siatek (zmierzone 2026-12-30: 348 zaplanowanych, 0 zwolnionych).
 * Zdefiniowana flaga (wartość `false` niczego innego nie zmienia) każe mu zwalniać od razu.
 */
globalThis.IS_REACT_ACT_ENVIRONMENT ??= false;

// Płótno Laboratorium wychodzi pod górny rząd przycisków (`--lab-top` w tokens.css) i pod zaokrąglone rogi dolnego panelu.
// Nie dalej: dolny panel i biblioteka są nieprzezroczyste, a hala rysowana pod nimi kosztowała 0,7 ms na klatkę.
const LAB_CANVAS = { position: 'absolute', inset: 'calc(-1 * var(--lab-top)) 0 -14px', width: 'auto', height: 'auto' };

// „Zdjęcie na voucher”: płótno kończy się nad paskiem, żeby nie zasłaniał dołu zdjęcia.
const PHOTO_CANVAS = { position: 'absolute', inset: '0 0 80px', width: 'auto', height: 'auto' };

// Uchwyty edycji w scenie: punkty na kończynach, kropki waypointów i pierścień obrotu kroku.
const NO_HANDLES = { handles: false, pathEditable: false, ring: null };

/** Escape wychodzi z trybu okładki i zdjęcia; pierwszy zamyka otwarte menu „Widok”. */
function useEscape(saving, onCancel) {
  // Layout: zwykły efekt czeka na klatkę i Escape zaraz po zapisie trafiał jeszcze w `saving`.
  useLayoutEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !saving && !document.querySelector(':popover-open') && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saving, onCancel]);
}

/**
 * Tryb „Okładka” (makieta 24.10, wariant B): ramka przyszłej okładki na scenie i pasek z zapisem.
 * Ramka to środkowe 4:5 sceny, czyli dokładnie `coverCrop` w `captureStill`: SVG z `meet` wpisuje
 * viewBox 4×5 w scenę tak samo, a to, co poza viewBoxem, przyciemnia ścieżka z dziurą. Bez zdarzeń
 * myszy, więc kamerą i waypointami steruje się dalej jak zwykle.
 */
function CoverFrame({ note, saving, ready, phone = false, onSave, onCancel }) {
  useEscape(saving, onCancel);
  return (
    <>
      <svg className="scene-cover" viewBox="0 0 4 5" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <path className="scene-cover__dim" d="M-100-100H104V105H-100ZM0 0V5H4V0Z" />
        <rect className="scene-cover__edge" width="4" height="5" />
        <path className="scene-cover__corners" d="M0 .3V0H.3M3.7 0H4V.3M4 4.7V5H3.7M.3 5H0V4.7" />
      </svg>
      <div className="scene-cover__bar">
        <b>{phone ? 'Ustaw kadr palcami' : 'Ustaw kamerę i waypoint'}</b>
        <span className="scene-cover__hint" role="status">
          {note ?? (phone ? 'Zdjęcie będzie okładką na stronie' : 'Esc zamyka')}
        </span>
        <button type="button" className="camlayers__btn" onClick={onCancel} disabled={saving}>
          Anuluj
        </button>
        {/* Przed końcem wczytywania płótno pokazuje pustą albo niedoczytaną scenę — taka okładka poszłaby na stronę. */}
        <button type="button" className="camlayers__btn scene-cover__save" onClick={onSave} disabled={saving || !ready}>
          {phone ? 'Zrób zdjęcie' : 'Zapisz okładkę'}
        </button>
      </div>
    </>
  );
}

/**
 * „Zdjęcie na voucher”: pasek z kadrem, nazwą i zapisem. Ramką jest samo płótno, które ma teraz
 * proporcję i rozmiar zdjęcia (`ExportFrame`). Po zapisie tryb zostaje: zwykle robi się kilka zdjęć.
 */
function PhotoBar({ photo, name, hint, ready, onFormat, onSave, onCancel }) {
  useEscape(photo.saving, onCancel);
  return (
    <form
      className="scene-cover__bar"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(new FormData(e.currentTarget).get('name'));
      }}
    >
      {Object.entries(PHOTO_FORMATS).map(([key, { label }]) => (
        <button
          key={key}
          type="button"
          className="camlayers__btn camcover"
          aria-pressed={photo.format === key}
          onClick={() => onFormat(key)}
          disabled={photo.saving}
        >
          {label}
        </button>
      ))}
      <input className="scene-cover__name" name="name" aria-label="Nazwa zdjęcia" defaultValue={name} maxLength={120} />
      <button type="button" className="camlayers__btn" onClick={onCancel} disabled={photo.saving}>
        Zamknij
      </button>
      <button type="submit" className="camlayers__btn scene-cover__save" disabled={photo.saving || !ready}>
        Zapisz zdjęcie
      </button>
      <span className="scene-cover__hint" role="status">
        {photo.note ?? hint ?? 'Esc zamyka'}
      </span>
    </form>
  );
}

/**
 * Środek studia — listwa widoku, scena, player i pasek edycji jako jedna całość (układ 2026-10-13,
 * wariant B: biblioteka po lewej, a w środku od góry listwa, scena, player, edycja). Biblioteka
 * i pasek edycji dają się zwinąć; to, co zostaje, wystarcza, żeby obejrzeć i odtworzyć Tor,
 * Figurę albo Sekwencję.
 *
 * `viewOnly` = „tylko podgląd" (telefon ≤720 px i publiczny player): scena bez uchwytów edycji, na niej
 * nakładka `viewerShell` zamiast listwy, playera i paska edycji.
 *
 * `children` lądują NA scenie, w jej prawym górnym rogu (banery błędów z `App`): nie przesuwają
 * układu i nie zasłaniają żadnej z bocznych kolumn.
 *
 * `film` (zakładka „Wideo", wariant C) bierze lewą połowę sceny, a płótno prawą. Miejsce na niego jest
 * w drzewie zawsze, także puste: płótno zostaje tym samym elementem i nie traci kontekstu WebGL ani modeli.
 */
export function Stage({ viewOnly = false, viewerShell = null, cameraProps, sceneProps, playerProps, crumbs, crumbFlyers, exp, three, editor = null, film = null, draw = null, children }) {
  const ink = useRef(null);
  const { scenery } = sceneProps;
  // Laboratorium: panele leżą na płótnie, a `.scene-wrap` to wolne miejsce między nimi (okruszki, banery, `LabFrame`).
  // Eksport, okładka i film obok awatara potrzebują całego kadru na widoku, więc płótno wraca w to miejsce.
  const { photo } = cameraProps;
  const underPanels = !viewOnly && !exp && !photo && !film && !cameraProps.coverMode;
  const frame = photo ? PHOTO_FORMATS[photo.format] : exp && FORMATS[exp.format];
  // Ekran wczytywania (`SceneLoader`): `Scene` zgłasza, że jest kompletna i narysowana (modele, Niebo, rekord z linku).
  // Pierwszy epizod zakrywa całe okno, każdy następny (Niebo dociąga teren, nowy flyer czeka na model) tylko scenę.
  const [loader, setLoader] = useState({ complete: false, episode: 0, kind: loadKey(scenery) });
  const onComplete = useCallback((complete) => setLoader((l) => nextEpisode(l, complete)), []);
  if (loader.kind !== loadKey(scenery)) setLoader((l) => onSceneryChange(l, loadKey(scenery)));
  return (
    <div className={viewerShell ? 'stage stage--viewer' : 'stage'}>
      {/* Publiczny player z tematem: zamiast listwy i paska studia nakładka `ViewerShell` (obok sceny w DOM-ie,
          CSS kładzie ją na scenie albo w panelu). Przełącznik „Punkty" bez uchwytów byłby kliknięciem donikąd. */}
      {viewerShell ? (
        // Na czas zdjęcia nakładka schodzi: w kadrze zostaje sama scena.
        !cameraProps.coverMode && <ViewerShell {...viewerShell} />
      ) : (
        <CameraStrip {...cameraProps} />
      )}

      <div
        className={`scene-wrap ${frame ? 'scene-wrap--export' : ''} ${photo ? 'scene-wrap--photo' : ''} ${film ? 'scene-wrap--film' : ''} ${draw?.on ? 'scene-wrap--drawing' : ''}`}
        data-scenery={scenery.kind}
        data-hall={scenery.hall}
        data-clouds={String(scenery.clouds)}
      >
        <Breadcrumbs items={crumbs} flyers={crumbFlyers} />
        {scenery.kind === 'sky' && (
          /* Podpis źródeł danych Nieba: krótki wiersz w rogu sceny, pełne brzmienie po rozwinięciu. */
          <details className="scene-credit">
            <summary>{t('Dane terenu')}: EOX · GUGiK · Copernicus</summary>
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
          label={scenery.kind === 'sky' ? t('Wczytuję niebo…') : t('Wczytuję tunel…')}
          complete={loader.complete}
          scoped={loader.episode > 0}
        />
        {film}
        {sceneProps.jump > 0 && loader.complete && <SkipJump key={sceneProps.jump} onSkip={sceneProps.onJumpEnd} />}
        <Canvas
          className="scene-canvas"
          style={underPanels ? LAB_CANVAS : photo ? PHOTO_CANVAS : undefined}
          shadows={!LITE}
          // Sufit na 2 — na telefonach z DPR 3 render byłby 2,25x droższy bez
          // widocznego zysku.
          // W Niebie 1,5 także na desktopie: tło to pełnoekranowe tekstury (`SKY_DPR_MAX` w sky.js).
          // W Laboratorium 1,8: płótno jest wyższe o górny rząd, a pikseli ma nie być więcej niż dawniej.
          dpr={LITE ? 0.5 : scenery.kind === 'sky' ? [1, SKY_DPR_MAX] : [1, viewOnly ? 2 : 1.8]}
          // Eksport wideo (D1): w trakcie renderu klatki krokuje `renderVideo` przez `advance`.
          // Prop, nie `setFrameloop` — `Canvas` przy każdym renderze ustawia `frameloop` z propsów.
          frameloop={exp?.job ? 'never' : 'always'}
          onCreated={(state) => {
            three.current = state.get;
          }}
          camera={{ position: VIEWS.free.position, fov: DEFAULT_FOV, near: 0.1, far: 100 }}
          gl={{ antialias: !LITE, powerPreference: 'high-performance' }}
        >
          <Scene {...sceneProps} revealed={loader.complete} onComplete={onComplete} {...(viewOnly || draw?.on ? NO_HANDLES : null)} {...(draw?.on ? { onBodyPick: null, onPathPick: null } : null)} draw={draw} ink={ink} />
          {underPanels && <LabFrame />}
          {frame && <ExportFrame width={frame.width} height={frame.height} />}
        </Canvas>
        {draw && <canvas ref={ink} className="scene-ink" style={underPanels ? LAB_CANVAS : undefined} aria-hidden="true" />}
        {draw && !viewerShell && <DrawDock draw={draw} />}
        {/* Bez komory (Niebo) i na przekroju nie ma szyby ani osi, więc plan nie miałby czego pokazać. */}
        {playerProps.direction && !draw?.on && scenery.kind === 'tunnel' && scenery.hall !== 'section' && !frame && !cameraProps.coverMode && clockBounds(sceneProps.flyers).duration > 0 && (
          <DirectionPlan flyers={sceneProps.flyers} player={sceneProps.player} />
        )}
        {cameraProps.coverMode && (
          <CoverFrame
            note={cameraProps.coverNote}
            saving={cameraProps.coverSaving}
            ready={loader.complete}
            phone={Boolean(viewerShell)}
            onSave={cameraProps.onCover}
            onCancel={() => cameraProps.onCoverMode(false)}
          />
        )}
        {photo && (
          <PhotoBar
            photo={photo}
            name={cameraProps.photoName}
            hint={cameraProps.photoHint}
            ready={loader.complete}
            onFormat={cameraProps.onPhoto}
            onSave={cameraProps.onPhotoSave}
            onCancel={() => cameraProps.onPhoto(null)}
          />
        )}
        <div className="warnings">{children}</div>
      </div>

      {/* Player i pasek edycji razem (układ 2026-10-13). */}
      {!viewerShell && (
        <div className="bottombar">
          <PlayerBar {...playerProps} />
          {editor}
        </div>
      )}
    </div>
  );
}
