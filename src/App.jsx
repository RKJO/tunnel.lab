import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from './scene/Scene';
import { ControlPanel } from './ui/ControlPanel';
import { VIEWS } from './scene/CameraRig';
import { findPose, DEFAULT_POSE_ID } from './poses';

export default function App() {
  const [poseId, setPoseId] = useState(DEFAULT_POSE_ID);
  const [view, setView] = useState('free');
  const [showShell, setShowShell] = useState(true);
  const [useModel, setUseModel] = useState(true);

  const pose = findPose(poseId);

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
        <Scene pose={pose} view={view} showShell={showShell} useModel={useModel} />
      </Canvas>

      <ControlPanel
        pose={pose}
        onPoseChange={setPoseId}
        view={view}
        onViewChange={setView}
        showShell={showShell}
        onShellToggle={() => setShowShell((v) => !v)}
        useModel={useModel}
        onModelToggle={() => setUseModel((v) => !v)}
      />
    </div>
  );
}
