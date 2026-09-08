import { useState, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from './scene/Scene.jsx';
import { ControlPanel } from './ui/ControlPanel.jsx';
import { VIEWS } from './scene/CameraRig.jsx';
import { POSES, DEFAULT_POSE_ID } from './poses/index.js';
import { applyOverrides } from './poses/tunable.js';
import { loadCustomPoses, saveCustomPose, deleteCustomPose } from './poses/store.js';

export default function App() {
  const [poseId, setPoseId] = useState(DEFAULT_POSE_ID);
  const [view, setView] = useState('free');
  const [showShell, setShowShell] = useState(true);

  // Dwie niezależne warstwy ruchu. Drgania domyślnie wyłączone — model ma stać
  // spokojnie, dopóki nie każe się mu lecieć.
  const [wind, setWind] = useState(0);
  const [travelAxis, setTravelAxis] = useState('none');
  const [travelAmplitude, setTravelAmplitude] = useState(0.6);
  const [travelPeriod, setTravelPeriod] = useState(4);

  const [custom, setCustom] = useState(loadCustomPoses);
  // Nadpisania per pozycja, żeby przełączenie i powrót nie gubiło strojenia.
  const [overrides, setOverrides] = useState({});

  const catalogue = useMemo(() => [...POSES, ...custom], [custom]);
  const base = catalogue.find((p) => p.id === poseId) ?? catalogue[0];
  const tuned = overrides[base.id];
  const pose = useMemo(() => applyOverrides(base, tuned), [base, tuned]);

  const setParam = (path, value) =>
    setOverrides((o) => ({ ...o, [base.id]: { ...(o[base.id] ?? {}), [path]: value } }));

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
        wind={wind}
        onWindChange={setWind}
        travelAxis={travelAxis}
        onTravelAxisChange={setTravelAxis}
        travelAmplitude={travelAmplitude}
        onTravelAmplitudeChange={setTravelAmplitude}
        travelPeriod={travelPeriod}
        onTravelPeriodChange={setTravelPeriod}
        overrides={tuned ?? {}}
        onParamChange={setParam}
        onResetPose={resetPose}
      />
    </div>
  );
}
