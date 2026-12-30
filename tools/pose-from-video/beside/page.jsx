/**
 * The studio's scene without the studio, for beside.mjs: `load(clip)` takes a draft and `shot(t, view)` gives the picture of it
 * at second `t` from `view` = `{ at, turn, fov }` as a JPEG. Nothing moves by itself: every picture is asked for.
 */
import { Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useThree } from '@react-three/fiber';
import { defineClip, sampleClip } from '../../../src/anim/clip.js';
import { POSES } from '../../../src/poses/index.js';
import { definePose } from '../../../src/poses/schema.js';
import { applyOverrides } from '../../../src/poses/tunable.js';
import { Flyer } from '../../../src/scene/Flyer.jsx';
import { TunnelScenery } from '../../../src/scene/TunnelScenery.jsx';

const asked = new URLSearchParams(window.location.search);
const [width, height] = [Number(asked.get('w')), Number(asked.get('h'))];
const by = new Map(POSES.map((p) => [p.id, p]));
const clock = { current: 0 };
let clip = null;
let tuned = null;

window.load = ({ eye: _, poses = [], ...plain }) => {
  for (const own of poses) by.set(own.id, definePose(own)); // Poses that came with the draft (entrance.mjs)
  clip = defineClip(plain);
  tuned = clip.waypoints.map((w) => applyOverrides(by.get(w.poseId), w.tune ?? {}));
};
const sample = () => (clip ? sampleClip(clip, clock.current, null, { poseOf: (_, i) => tuned[i] }) : null);

function Camera() {
  const { gl, scene, camera, advance } = useThree();
  useEffect(() => {
    let now = 0;
    window.shot = (t, { at, turn, fov }) => {
      camera.position.set(...at);
      camera.quaternion.set(...turn);
      Object.assign(camera, { fov, near: 0.05, far: 200, aspect: width / height });
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      clock.current = t;
      // Twice: the avatar's bones are set in one frame and its skin follows them in the next.
      for (let k = 0; k < 2; k++) advance((now += 0.05));
      gl.render(scene, camera);
      return gl.domElement.toDataURL('image/jpeg', 0.92);
    };
    window.ready = true;
  }, [gl, scene, camera, advance]);
  return null;
}

const root = document.getElementById('root');
Object.assign(root.style, { width: `${width}px`, height: `${height}px` });
window.load(await (await fetch('/first.json')).json());
createRoot(root).render(
  <Canvas frameloop="never" dpr={1} gl={{ preserveDrawingBuffer: true, antialias: true }} camera={{ manual: true }}>
    <TunnelScenery showShell showCompetition hall="wood" light={1.7} />
    <Suspense fallback={null}><Flyer sample={sample} avatar={asked.get('avatar')} windClock={clock} onReady={() => (window.body = true)} /></Suspense>
    <Camera />
  </Canvas>,
);
