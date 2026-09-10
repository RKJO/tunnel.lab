import { useState, useMemo, useEffect, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from './scene/Scene.jsx';
import { ControlPanel } from './ui/ControlPanel.jsx';
import { useHistory } from './ui/useHistory.js';
import { VIEWS, JUDGE_VIEWS } from './scene/CameraRig.jsx';
import { POSES, DEFAULT_POSE_ID } from './poses/index.js';
import { applyOverrides, setAngle, setGroupAngles, collapseSides } from './poses/tunable.js';
import { loadCustomPoses, saveCustomPose, deleteCustomPose } from './poses/store.js';
import {
  emptyClip,
  moveKey,
  appendKey,
  removeKey,
  setClosed,
  setClipFacing,
  setKeyFacing,
  flightLimit,
  clipSize,
  scaleClipTo,
  setKeyPose,
} from './anim/clip.js';
import { carve, verticalOrbit, line, turn } from './anim/patterns.js';
import { useClipPlayer } from './ui/useClipPlayer.js';

export default function App() {
  const [view, setView] = useState('free');
  const [showShell, setShowShell] = useState(true);
  // Sidelines, Centreline i Ringi z reguł FAI. Domyślnie wyłączone — na
  // briefingu dla pierwszego lotu tylko przeszkadzają.
  const [showCompetition, setShowCompetition] = useState(false);
  // Uchwyty pozowania i tor lotu chowają się osobno: pierwsze zaśmiecają
  // sylwetkę, drugi komorę. Jeden wspólny przycisk zmuszałby do gaszenia
  // jednego, żeby zobaczyć drugie.
  const [handles, setHandles] = useState(true);
  const [showPath, setShowPath] = useState(true);
  const [follow, setFollow] = useState(false);

  // Drgania domyślnie wyłączone — model ma stać spokojnie, dopóki nie każe się
  // mu lecieć. Działają też w locie, bo to one sprawiają, że lot wygląda jak lot.
  const [wind, setWind] = useState(0);


  const [custom, setCustom] = useState(loadCustomPoses);

  /**
   * Edytowany stan pod historią: która pozycja jest oglądana i jej nadpisania.
   *
   * Nadpisania są per pozycja, żeby przełączenie i powrót nie gubiło strojenia.
   * To fragment pozy (`{ body, joints }`), a nie mapa ścieżek — inaczej nie da
   * się zapisać "lewa ręka inaczej niż prawa".
   *
   * `poseId` siedzi w tej samej migawce, więc cofnięcie wraca do pozycji, przy
   * której ta zmiana powstała — inaczej Ctrl+Z ruszałby czymś niewidocznym.
   */
  const edit = useHistory({ poseId: DEFAULT_POSE_ID, overrides: {}, clip: emptyClip() });
  const { poseId, overrides, clip } = edit.value;

  // Przełączenie pozycji nie jest edycją, więc nie zostawia wpisu w historii.
  const setPoseId = (id) => edit.replace((v) => ({ ...v, poseId: id }));
  const editOverrides = (fn, key) =>
    edit.commit((v) => ({ ...v, overrides: fn(v.overrides) }), key);

  const [symmetric, setSymmetric] = useState(true);

  /*
   * Tor lotu. Klip siedzi w tej samej migawce co poza, więc Ctrl+Z cofa jedną
   * historią i przeciągnięcie klatki, i ruch suwaka — użytkownik ma jeden stos,
   * nie dwa rozjeżdżające się.
   *
   * Zaznaczenie klatki NIE jest edycją i nie idzie do historii. Jest przycinane
   * przy odczycie, bo cofnięcie może skrócić listę klatek pod spodem.
   */
  const [selected, setSelected] = useState(0);
  const selectedKey = Math.min(selected, clip.keys.length - 1);

  const player = useClipPlayer();

  // Zaznaczenie klatki przestawia czas na jej moment. Dzięki temu flyer stoi
  // dokładnie na uchwycie, który trzymasz — jedno źródło pozycji, bez osobnego
  // trybu "statyczny".
  const selectKey = (i) => {
    setSelected(i);
    player.seek(clip.keys[i]?.t ?? 0);
  };

  const editClip = (fn, key) => edit.commit((v) => ({ ...v, clip: fn(v.clip) }), key);

  const moveSelected = (index, at) =>
    editClip((c) => moveKey(c, index, at, limit), `key|${index}`);
  const addKey = () => {
    editClip(appendKey);
    setSelected(clip.keys.length);
  };
  const dropKey = () => {
    editClip((c) => removeKey(c, selectedKey));
    setSelected(Math.max(0, selectedKey - 1));
  };

  const [patternPeriod, setPatternPeriod] = useState(4);

  // Wzorce wchodzą w maksymalnym rozmiarze, jaki komora mieści przy ich zwrocie
  // — figura zawodnicza wykorzystuje całą szerokość tunelu. Zmniejsza się je
  // potem suwakiem, który skaluje już wpisane klatki.
  const insertPattern = (make, extra = {}) => {
    editClip(() => make({ period: patternPeriod, limit, pose, ...extra }));
    setSelected(0);
    player.seek(0);
  };

  // Suwak jest bezwzględny: podaje docelową wielkość toru, nie mnożnik. Klucz
  // sklejania sprawia, że całe przeciągnięcie to jeden krok cofnięcia.
  const scaleTrack = (size) => editClip((c) => scaleClipTo(c, size, limit, pose), 'scale');

  const PATTERN_BUTTONS = [
    ['Carving', () => insertPattern(carve, { facing: 'inface' })],
    ['Eagle', () => insertPattern(verticalOrbit, { lead: 'head' })],
    ['Reverse Eagle', () => insertPattern(verticalOrbit, { lead: 'feet' })],
    ['Przód / tył', () => insertPattern(line, { axis: 'forward' })],
    ['Side slide', () => insertPattern(line, { axis: 'side' })],
    ['Góra / dół', () => insertPattern(line, { axis: 'vertical' })],
    ['Turn w miejscu', () => insertPattern(turn)],
  ];

  // Przypisanie pozycji do klatki. Stąd biorą się przejścia w locie: klatka 1
  // belly, klatka 2 back, a obrót między nimi liczy się z toru.
  const assignPose = () => editClip((c) => setKeyPose(c, selectedKey, base.id));
  const clearPose = () => editClip((c) => setKeyPose(c, selectedKey, null));

  const toggleLoop = () => editClip((c) => setClosed(c, !c.closed));
  const changeClipFacing = (facing) => editClip((c) => setClipFacing(c, facing));
  const changeKeyFacing = (facing) => editClip((c) => setKeyFacing(c, [selectedKey], facing));

  const catalogue = useMemo(() => [...POSES, ...custom], [custom]);
  const base = catalogue.find((p) => p.id === poseId) ?? catalogue[0];
  const tuned = overrides[base.id];
  const pose = useMemo(() => applyOverrides(base, tuned), [base, tuned]);
  const changed = useMemo(() => countAngles(tuned), [tuned]);

  // Dokąd wolno lecieć TĄ sylwetką. Zasięg liczony osobno w poziomie i w dół,
  // więc w pozycjach pionowych da się podlecieć bliżej szyby niż w poziomych —
  // nogi idą tam w dół, a nie na boki.
  const limit = useMemo(() => flightLimit(pose), [pose]);

  /*
   * Pozycje gotowe do przypisania klatkom, po jednej TOŻSAMOŚCI na identyfikator.
   * Bez tej mapy `applyOverrides` tworzyłby nowy obiekt przy każdej klatce
   * animacji, a wtedy cache'e liczone po tożsamości pozy (zasięg sylwetki,
   * kierunek celujący) budowałyby rig sześćdziesiąt razy na sekundę.
   */
  const posesById = useMemo(() => {
    const map = new Map();
    for (const entry of catalogue) map.set(entry.id, applyOverrides(entry, overrides[entry.id]));
    return map;
  }, [catalogue, overrides]);

  const poseOf = useCallback(
    (key) => (key?.poseId ? posesById.get(key.poseId) ?? null : null),
    [posesById]
  );

  // Klucz sklejania: przeciągnięcie JEDNEGO suwaka ma być jednym krokiem
  // cofnięcia, ruszenie następnego zaczyna nowy.
  const setParam = (control, side, value) =>
    editOverrides(
      (o) => ({ ...o, [base.id]: setAngle(o[base.id] ?? {}, control, side, value) }),
      `${control.path}|${side ?? ''}`
    );

  // Chwytanie kończyny rusza kilkoma kątami naraz, ale zapisuje je w to samo
  // miejsce co suwaki — jedna wartość, dwa sposoby ustawiania. Bez klucza:
  // całe przeciągnięcie obejmuje gest z PoseHandles.
  const aimParam = (group, side, angles) =>
    editOverrides((o) => ({
      ...o,
      [base.id]: setGroupAngles(o[base.id] ?? {}, group, side, angles),
    }));

  // Włączenie blokady wyrównuje strony do lewej. Zostawienie rozjechanych
  // wartości pod spodem znaczyłoby, że wspólny suwak rusza czymś niewidocznym.
  const toggleSymmetry = () => {
    if (!symmetric) {
      editOverrides((o) => ({ ...o, [base.id]: collapseSides(pose, o[base.id] ?? {}) }));
    }
    setSymmetric((on) => !on);
  };

  // Schowanie linii zabiera przyciski ujęć sędziowskich, więc kamera nie mogłaby
  // z nich wyjechać: żaden widok nie byłby podświetlony, a jedyną drogą powrotu
  // byłoby ponowne włączenie linii.
  // Wejście w ujęcie sędziowskie wyłącza śledzenie — inaczej przycisk byłby
  // włączony, a kamera i tak by stała, czyli panel kłamałby o stanie.
  const changeView = (next) => {
    if (JUDGE_VIEWS[next]) setFollow(false);
    setView(next);
  };

  const toggleCompetition = () => {
    if (showCompetition && JUDGE_VIEWS[view]) setView('free');
    setShowCompetition((v) => !v);
  };

  const resetPose = () =>
    editOverrides((o) => {
      const next = { ...o };
      delete next[base.id];
      return next;
    });

  const savePose = (name, category) => {
    const { poses, id } = saveCustomPose(custom, { name, category, pose });
    setCustom(poses);
    // Zapisana pozycja staje się nową bazą, więc nadpisania są już niepotrzebne.
    // Idzie przez `replace`, nie `commit`: zapis nie jest edycją pozy i nie ma
    // zostawiać wpisu. Inaczej Ctrl+Z tuż po zapisie cofa do STAREJ pozycji,
    // czyli po cichu wyprowadza z tej, którą się właśnie zapisało.
    edit.replace((v) => {
      const overrides = { ...v.overrides };
      delete overrides[base.id];
      return { ...v, overrides, poseId: id };
    });
  };

  const removePose = (id) => {
    setCustom((c) => deleteCustomPose(c, id));
    if (id === poseId) setPoseId(DEFAULT_POSE_ID);
  };

  // Ctrl+Z / Ctrl+Shift+Z. Pole nazwy pozycji ma własne cofanie w przeglądarce,
  // więc przy wpisywaniu tekstu skrót zostawiamy w spokoju.
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      e.preventDefault();
      if (e.shiftKey) edit.redo();
      else edit.undo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [edit.undo, edit.redo]);

  return (
    <div className="app">
      <Canvas
        shadows
        // Sufit na 2 — na telefonach z DPR 3 render byłby 2,25x droższy bez
        // widocznego zysku.
        dpr={[1, 2]}
        camera={{ position: VIEWS.free.position, fov: 50, near: 0.1, far: 100 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <Scene
          pose={pose}
          clip={clip}
          selectedKey={selectedKey}
          onKeySelect={selectKey}
          onKeyMove={moveSelected}
          view={view}
          showShell={showShell}
          showCompetition={showCompetition}
          wind={wind}
          player={player}
          poseOf={poseOf}
          follow={follow}
          handles={handles}
          showPath={showPath}
          symmetric={symmetric}
          onAim={aimParam}
          onGestureStart={edit.beginGesture}
          onGestureEnd={edit.endGesture}
        />
      </Canvas>

      <ControlPanel
        pose={pose}
        poses={catalogue}
        poseId={base.id}
        onPoseChange={setPoseId}
        onPoseDelete={removePose}
        onPoseSave={savePose}
        view={view}
        onViewChange={changeView}
        follow={follow}
        onFollowToggle={() => setFollow((v) => !v)}
        showShell={showShell}
        onShellToggle={() => setShowShell((v) => !v)}
        showCompetition={showCompetition}
        onCompetitionToggle={toggleCompetition}
        handles={handles}
        onHandlesToggle={() => setHandles((v) => !v)}
        showPath={showPath}
        onPathToggle={() => setShowPath((v) => !v)}
        wind={wind}
        onWindChange={setWind}
        clip={clip}
        selectedKey={selectedKey}
        onKeySelect={selectKey}
        onKeyMove={moveSelected}
        onKeyAdd={addKey}
        onKeyRemove={dropKey}
        onLoopToggle={toggleLoop}
        onClipFacingChange={changeClipFacing}
        onKeyFacingChange={changeKeyFacing}
        patterns={PATTERN_BUTTONS}
        trackSize={clipSize(clip)}
        onTrackScale={scaleTrack}
        patternPeriod={patternPeriod}
        onPatternPeriodChange={setPatternPeriod}
        limit={limit}
        player={player}
        currentPoseName={base.name ?? base.id}
        onKeyPoseAssign={assignPose}
        onKeyPoseClear={clearPose}
        changed={changed}
        symmetric={symmetric}
        onSymmetryToggle={toggleSymmetry}
        onParamChange={setParam}
        onResetPose={resetPose}
        onUndo={edit.undo}
        onRedo={edit.redo}
        canUndo={edit.canUndo}
        canRedo={edit.canRedo}
      />
    </div>
  );
}

/** Ile pojedynczych kątów zostało ruszonych — licznik "N zmian" w panelu. */
function countAngles(fragment) {
  if (!fragment) return 0;
  let n = Object.keys(fragment.body ?? {}).length;
  for (const [group, angles] of Object.entries(fragment.joints ?? {})) {
    if (!angles) continue;
    n +=
      group === 'left' || group === 'right'
        ? Object.values(angles).reduce((s, a) => s + Object.keys(a ?? {}).length, 0)
        : Object.keys(angles).length;
  }
  return n;
}
