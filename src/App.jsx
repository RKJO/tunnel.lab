import { useState, useMemo, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from './scene/Scene.jsx';
import { ControlPanel } from './ui/ControlPanel.jsx';
import { useHistory } from './ui/useHistory.js';
import { VIEWS, JUDGE_VIEWS } from './scene/CameraRig.jsx';
import { POSES, DEFAULT_POSE_ID } from './poses/index.js';
import { applyOverrides, setAngle, setGroupAngles, collapseSides } from './poses/tunable.js';
import { loadCustomPoses, saveCustomPose, deleteCustomPose } from './poses/store.js';

export default function App() {
  const [view, setView] = useState('free');
  const [showShell, setShowShell] = useState(true);
  // Sidelines, Centreline i Ringi z reguł FAI. Domyślnie wyłączone — na
  // briefingu dla pierwszego lotu tylko przeszkadzają.
  const [showCompetition, setShowCompetition] = useState(false);
  const [handles, setHandles] = useState(true);

  // Dwie niezależne warstwy ruchu. Drgania domyślnie wyłączone — model ma stać
  // spokojnie, dopóki nie każe się mu lecieć.
  const [wind, setWind] = useState(0);
  const [travelAxis, setTravelAxis] = useState('none');
  const [travelAmplitude, setTravelAmplitude] = useState(0.6);
  const [travelPeriod, setTravelPeriod] = useState(4);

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
  const edit = useHistory({ poseId: DEFAULT_POSE_ID, overrides: {} });
  const { poseId, overrides } = edit.value;

  // Przełączenie pozycji nie jest edycją, więc nie zostawia wpisu w historii.
  const setPoseId = (id) => edit.replace((v) => ({ ...v, poseId: id }));
  const editOverrides = (fn, key) =>
    edit.commit((v) => ({ ...v, overrides: fn(v.overrides) }), key);

  const [symmetric, setSymmetric] = useState(true);

  const catalogue = useMemo(() => [...POSES, ...custom], [custom]);
  const base = catalogue.find((p) => p.id === poseId) ?? catalogue[0];
  const tuned = overrides[base.id];
  const pose = useMemo(() => applyOverrides(base, tuned), [base, tuned]);
  const changed = useMemo(() => countAngles(tuned), [tuned]);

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
          view={view}
          showShell={showShell}
          showCompetition={showCompetition}
          wind={wind}
          travelAxis={travelAxis}
          travelAmplitude={travelAmplitude}
          travelPeriod={travelPeriod}
          handles={handles}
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
        onViewChange={setView}
        showShell={showShell}
        onShellToggle={() => setShowShell((v) => !v)}
        showCompetition={showCompetition}
        onCompetitionToggle={toggleCompetition}
        handles={handles}
        onHandlesToggle={() => setHandles((v) => !v)}
        wind={wind}
        onWindChange={setWind}
        travelAxis={travelAxis}
        onTravelAxisChange={setTravelAxis}
        travelAmplitude={travelAmplitude}
        onTravelAmplitudeChange={setTravelAmplitude}
        travelPeriod={travelPeriod}
        onTravelPeriodChange={setTravelPeriod}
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
