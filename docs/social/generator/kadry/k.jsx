import * as THREE from 'three';
import { Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { TunnelScenery } from '../../../../src/scene/TunnelScenery.jsx';
import { Scenery } from '../../../../src/scene/Scenery.jsx';
import { Flyer } from '../../../../src/scene/Flyer.jsx';
import { POSES } from '../../../../src/poses/index.js';
import { defineClip, sampleClip, frontDeg } from '../../../../src/anim/clip.js';
const PUB = {
 'back-neutral':{body:{yaw:0,roll:-60,pitch:-90},joints:{hip:{extend:-89,rotate:16,spread:-11},head:{pitch:0},knee:{bend:75},ankle:{roll:11,point:-6},elbow:{bend:64},pelvis:{tuck:-29},clavicle:{lift:0,forward:-15},shoulder:{twist:73,abduct:133,forward:27},spineMid:{arch:2},spineLower:{arch:0},spineUpper:{arch:0,twist:0}}},
 'belly-neutral':{body:{yaw:0,roll:-97,pitch:90},joints:{hip:{extend:0,rotate:23,spread:17},head:{pitch:70},knee:{bend:46},ankle:{point:20},elbow:{bend:109},wrist:{bend:-5,twist:30,deviate:20},pelvis:{hike:0,tuck:-0.6},clavicle:{lift:-10,forward:-20},shoulder:{twist:86,abduct:86,forward:1},spineMid:{arch:0},spineLower:{arch:5},spineUpper:{arch:-1,twist:0}}},
 'head-down-neutral':{body:{yaw:0,roll:0,pitch:180},joints:{hip:{extend:0,spread:14},head:{pitch:-1},knee:{bend:102},ankle:{roll:-11,point:-12},elbow:{bend:57},pelvis:{tuck:4},clavicle:{lift:6,forward:-2},shoulder:{twist:9,abduct:58,forward:40},spineMid:{arch:8},spineLower:{arch:-19},spineUpper:{arch:15,twist:0}}},
 'sit-neutral':{body:{yaw:-20,roll:0,pitch:0},joints:{hip:{extend:-98,rotate:9,spread:18},head:{pitch:-6},knee:{bend:99},ankle:{roll:-18,point:-15},elbow:{bend:101},pelvis:{tuck:-7.2},clavicle:{lift:1,forward:-24},shoulder:{twist:-24,abduct:93,forward:17},spineMid:{arch:0.7},spineLower:{arch:7.9},spineUpper:{arch:8}}},
};
const base = Object.fromEntries(POSES.map((p) => [p.id, PUB[p.id] ? { ...p, ...PUB[p.id] } : p]));
// p: id albo {id, joints:{group:{...}}, joints L/R}
const pose = (p) => {
  if (typeof p === 'string') return base[p];
  const b = base[p.id];
  const joints = { ...b.joints };
  for (const [g, v] of Object.entries(p.joints ?? {})) joints[g] = { ...joints[g], ...v };
  return { ...b, body: { ...b.body, ...p.body }, joints, ...(p.left ? { left: p.left } : {}), ...(p.right ? { right: p.right } : {}), ...(p.sides ?? {}) };
};
window.__base = base;
function Fly({ f, i, sky }) {
  const a = pose(f.p), b = f.to ? pose(f.to) : a;
  const at = { x: f.at[0], y: f.at[1], z: f.at[2] };
  const clip = defineClip({ id: 'k', label: 'k', waypoints: [
    { t: 0, at, heading: (f.face ?? 0) - frontDeg(a) },
    { t: 1, at: { ...at, x: at.x + 1e-4 }, heading: (f.faceTo ?? f.face ?? 0) - frontDeg(b) } ] });
  const s = sampleClip(clip, f.f ?? 0, null, { poseOf: (_, k) => (k === 0 ? a : b) });
  if (f.bank) s.orientation.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (f.bank * Math.PI) / 180));
  return <Flyer sample={() => s} seed={i} avatar={f.av ?? 'tunnel-red'} sky={sky} />;
}
function Cam({ c }) {
  const { camera, size } = useThree();
  useFrame(() => { camera.position.set(...c.pos); camera.up.set(...(c.up ?? [0, 1, 0])); camera.fov = c.fov ?? 40; camera.aspect = size.width / size.height; camera.lookAt(...(c.look ?? [0, 1.4, 0])); camera.updateProjectionMatrix(); });
  return null;
}
let count = 0;
function Count({ sky }) { useFrame(({ scene }) => { if (sky) scene.background = null; window.__frames = ++count; }); return null; }
const SKYF = [{ clip: defineClip({ id: 's', label: 's', waypoints: [{ t: 0, at: { x: 0, y: 1.4, z: 0 } }] }), pose: base['belly-neutral'], poseOf: () => base['belly-neutral'], offset: { x: 0, z: 0 } }];
const player = { exporting: { current: false }, flags: { current: { playing: false } }, time: { current: 0 } };
function App() {
  const [s, set] = useState(null);
  useEffect(() => { window.__set = set; }, []);
  if (!s) return null;
  return <Canvas shadows dpr={1} gl={{ antialias: true, preserveDrawingBuffer: true }} camera={{ near: 0.05, far: s.sky ? 60000 : 100 }}>
    <Suspense fallback={null}>
      {s.sky ? <Scenery scenery={{ kind: 'sky', clouds: true }} flyers={SKYF} player={player} lite /> :
      <TunnelScenery showShell={s.shell !== false} showCompetition={!!s.lines} hall="wood" light={s.light ?? 1.7} />}
      {s.fly.map((f, i) => <Fly key={i} f={f} i={i} sky={!!s.sky} />)}
      {(s.path ?? []).map((l, i) => <Line key={i} points={l.pts} color={l.color ?? '#ef3b24'} lineWidth={l.w ?? 5} />)}
      <Cam c={s.cam} /><Count sky={s.sky} />
    </Suspense>
  </Canvas>;
}
createRoot(document.getElementById('r')).render(<App />);
