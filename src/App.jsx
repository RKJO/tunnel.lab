import { useState, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from './scene/Scene.jsx';
import { ControlPanel } from './ui/ControlPanel.jsx';
import { VIEWS } from './scene/CameraRig.jsx';
import { findPose, DEFAULT_POSE_ID } from './poses/index.js';
import { applyOverrides } from './poses/tunable.js';

export default function App() {
  const [poseId, setPoseId] = useState(DEFAULT_POSE_ID);
  const [view, setView] = useState('free');
  const [showShell, setShowShell] = useState(true);
  const [motion, setMotion] = useState(1);
  // Nadpisania trzymamy per pozycja, żeby przełączenie na inną i powrót nie
  // gubiło strojenia.
  const [overrides, setOverrides] = useState({});

  const base = findPose(poseId);
  const tuned = overrides[poseId] ?? {};
  const pose = useMemo(() => applyOverrides(base, tuned), [base, tuned]);

  const setParam = (path, value) =>
    setOverrides((o) => ({ ...o, [poseId]: { ...(o[poseId] ?? {}), [path]: value } }));

  const resetPose = () =>
    setOverrides((o) => {
      const next = { ...o };
      delete next[poseId];
      return next;
    });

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
        <Scene pose={pose} view={view} showShell={showShell} motion={motion} />
      </Canvas>

      <ControlPanel
        pose={pose}
        poseId={poseId}
        onPoseChange={setPoseId}
        view={view}
        onViewChange={setView}
        showShell={showShell}
        onShellToggle={() => setShowShell((v) => !v)}
        motion={motion}
        onMotionChange={setMotion}
        overrides={tuned}
        onParamChange={setParam}
        onResetPose={resetPose}
      />
    </div>
  );
}
