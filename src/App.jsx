import { useState, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from './scene/Scene.jsx';
import { ControlPanel } from './ui/ControlPanel.jsx';
import { VIEWS } from './scene/CameraRig.jsx';
import { POSES, DEFAULT_POSE_ID } from './poses/index.js';
import { applyOverrides, setAngle, setGroupAngles, collapseSides } from './poses/tunable.js';
import { loadCustomPoses, saveCustomPose, deleteCustomPose } from './poses/store.js';

export default function App() {
  const [poseId, setPoseId] = useState(DEFAULT_POSE_ID);
  const [view, setView] = useState('free');
  const [showShell, setShowShell] = useState(true);
  const [handles, setHandles] = useState(true);

  // Dwie niezależne warstwy ruchu. Drgania domyślnie wyłączone — model ma stać
  // spokojnie, dopóki nie każe się mu lecieć.
  const [wind, setWind] = useState(0);
  const [travelAxis, setTravelAxis] = useState('none');
  const [travelAmplitude, setTravelAmplitude] = useState(0.6);
  const [travelPeriod, setTravelPeriod] = useState(4);

  const [custom, setCustom] = useState(loadCustomPoses);
  // Nadpisania per pozycja, żeby przełączenie i powrót nie gubiło strojenia.
  // To fragment pozy (`{ body, joints }`), a nie mapa ścieżek — inaczej nie da
  // się zapisać "lewa ręka inaczej niż prawa".
  const [overrides, setOverrides] = useState({});
  const [symmetric, setSymmetric] = useState(true);

  const catalogue = useMemo(() => [...POSES, ...custom], [custom]);
  const base = catalogue.find((p) => p.id === poseId) ?? catalogue[0];
  const tuned = overrides[base.id];
  const pose = useMemo(() => applyOverrides(base, tuned), [base, tuned]);
  const changed = useMemo(() => countAngles(tuned), [tuned]);

  const setParam = (control, side, value) =>
    setOverrides((o) => ({ ...o, [base.id]: setAngle(o[base.id] ?? {}, control, side, value) }));

  // Chwytanie kończyny rusza kilkoma kątami naraz, ale zapisuje je w to samo
  // miejsce co suwaki — jedna wartość, dwa sposoby ustawiania.
  const aimParam = (group, side, angles) =>
    setOverrides((o) => ({
      ...o,
      [base.id]: setGroupAngles(o[base.id] ?? {}, group, side, angles),
    }));

  // Włączenie blokady wyrównuje strony do lewej. Zostawienie rozjechanych
  // wartości pod spodem znaczyłoby, że wspólny suwak rusza czymś niewidocznym.
  const toggleSymmetry = () =>
    setSymmetric((on) => {
      if (!on) setOverrides((o) => ({ ...o, [base.id]: collapseSides(pose, o[base.id] ?? {}) }));
      return !on;
    });

  const resetPose = () =>
    setOverrides((o) => {
      const next = { ...o };
      delete next[base.id];
      return next;
    });

  const savePose = (name, category) => {
    const { poses, id } = saveCustomPose(custom, { name, category, pose });
    setCustom(poses);
    // Zapisana pozycja staje się nową bazą, więc nadpisania są już niepotrzebne.
    resetPose();
    setPoseId(id);
  };

  const removePose = (id) => {
    setCustom((c) => deleteCustomPose(c, id));
    if (id === poseId) setPoseId(DEFAULT_POSE_ID);
  };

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
          wind={wind}
          travelAxis={travelAxis}
          travelAmplitude={travelAmplitude}
          travelPeriod={travelPeriod}
          handles={handles}
          symmetric={symmetric}
          onAim={aimParam}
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
