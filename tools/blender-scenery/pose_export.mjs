/**
 * Poza i ruch z playera dla Blendera. Ten sam retarget co w przeglądarce (`applyPoseToBones`),
 * wynik to macierze kości xbota w układzie Armature (cm, Y-up jak w glTF) — spoczynkowe
 * i po pozie — plus orientacja sylwetki jak w `sampleClip` (kurs · body) i skala do FLYER_HEIGHT.
 *
 * Jedna poza:
 *   node tools/blender-scenery/pose_export.mjs [--pose belly-neutral] [--heading -90] [--out pose.json]
 * Sekwencja (klatki z czasu playera): `--seq carve` = wzorzec carvingu z `patterns.js` na pozie `--pose`,
 * `--seq tor.json` = Tor zapisany w aplikacji (JSON z `/api/clips/<slug>/` albo samo `data`), Pozycje z katalogu
 * po `poseId` + `tune`, kurs jak w App.jsx:
 *   node tools/blender-scenery/pose_export.mjs --seq carve|tor.json [--poses poses.json] [--pose belly-neutral]
 *        [--fps 24] [--period 4] [--wind 1,0.5] [--cam-lag 0.5] [--out frames.json]
 * `--poses` = Pozycje własne z bazy (JSON z `/api/poses/`), gdy Tor używa Pozycji spoza katalogu w kodzie.
 * Na klatkę: poza z drganiami (`windIdle`), pozycja na torze (`sampleClip`), droga spadania (`fallTable`,
 * prędkość wg orientacji) i wygładzona pozycja dla kamery-operatora (`follow`). Układ three.js (m, Y-up).
 *
 * Kurs −90° kładzie głowę ku −X (zachód) — kamera z `scene.py` patrzy na południe i widzi bok.
 * `flyer.py` przelicza macierze na pozę kości Blendera.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { loadSkeletonFromGlb } from '../../scripts/glb-skeleton.mjs';
import { applyPoseToBones, collectBones, boneOf, ROOT_BONE } from '../../src/scene/retarget.js';
import { POSES } from '../../src/poses/index.js';
import { deg, orientationOf, definePose } from '../../src/poses/schema.js';
import { FLYER_HEIGHT, FLIGHT_ALTITUDE } from '../../src/scene/dimensions.js';
import { sampleClip, posesAt, defineClip, bakeOrientation, poseIdAt, clipDuration } from '../../src/anim/clip.js';
import { applyOverrides } from '../../src/poses/tunable.js';
import { carve } from '../../src/anim/patterns.js';
import { windIdle } from '../../src/scene/windIdle.js';
import { fallSpeed, fallTable, fallAt } from '../../src/scene/sky.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (name, def) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : def);
const poseId = arg('--pose', 'belly-neutral');
const seq = arg('--seq', null);
const out = path.resolve(arg('--out', path.join(HERE, seq ? 'frames.json' : 'pose.json')));

// Pozycje spoza katalogu w kodzie (własne, z bazy): `--poses plik.json` = odpowiedź `/api/poses/` albo jeden
// rekord; aplikacja robi z rekordu `definePose(record.data)` (src/data/repo.js), tu tak samo. Własne mają
// pierwszeństwo przed katalogiem, jak w App.jsx.
const posesFile = arg('--poses', null);
const custom = posesFile
  ? [].concat(JSON.parse(fs.readFileSync(posesFile, 'utf8'))).map((r) => definePose({ ...(r.data ?? r), custom: true }))
  : [];
const ALL_POSES = [...custom, ...POSES.filter((p) => !custom.some((c) => c.id === p.id))];
const pose = ALL_POSES.find((p) => p.id === poseId);
if (!pose) {
  console.error(`brak pozy „${poseId}”; są: ${ALL_POSES.map((p) => p.id).join(', ')}`);
  process.exit(1);
}

const { scene, gltf, nodes } = loadSkeletonFromGlb(path.join(HERE, '../../public/models/xbot.glb'));
for (const skin of gltf.skins ?? []) for (const j of skin.joints) nodes[j].isBone = true;
const bones = collectBones(scene);
const joints = Object.values(bones);
const armature = boneOf(bones, ROOT_BONE).parent;
scene.updateMatrixWorld(true);
const rel = (o) => new THREE.Matrix4().copy(armature.matrixWorld).invert().multiply(o.matrixWorld).toArray();
const matrices = () => Object.fromEntries(joints.map((b) => [b.name, rel(b)]));
const rest = matrices();
const hips = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(rest[ROOT_BONE]));
// Skala jak w Flyer.jsx: HeadTop_End − LeftToeBase → FLYER_HEIGHT.
const y = (n) => boneOf(bones, n).getWorldPosition(new THREE.Vector3()).y;
const scale = FLYER_HEIGHT / (y('mixamorig:HeadTop_End') - y('mixamorig:LeftToeBase'));

/** Macierze po pozie — `applyPoseToBones` liczy kalibrację z pierwszego wywołania, więc spoczynek już zdjęty. */
function posed(p) {
  applyPoseToBones(bones, p);
  scene.updateMatrixWorld(true);
  return matrices();
}

const bodyQuat = (p, heading) =>
  new THREE.Quaternion()
    .setFromEuler(new THREE.Euler(deg(p.body.pitch), deg(p.body.yaw), deg(p.body.roll)))
    .premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), deg(heading)));

const write = (data, note) => {
  fs.writeFileSync(out, JSON.stringify(data));
  console.log(`${path.relative(process.cwd(), out)}: ${note}, ${joints.length} kości, skala ×${scale.toFixed(4)}`);
};

if (!seq) {
  const heading = Number(arg('--heading', -90));
  const pb = posed(pose);
  write(
    {
      pose: poseId, heading, scale, hips: hips.toArray(), orientation: bodyQuat(pose, heading).toArray(),
      bones: Object.fromEntries(joints.map((b) => [b.name, { rest: rest[b.name], posed: pb[b.name] }])),
    },
    `${pose.name}, kurs ${heading}°`
  );
} else {
  const fps = Number(arg('--fps', 24));
  const period = Number(arg('--period', 4));
  const [nawiew, turbulencja] = arg('--wind', '1,0.5').split(',').map(Number);
  const lag = Number(arg('--cam-lag', 0.5));
  // Tor zapisany w aplikacji (JSON z API `/api/clips/<slug>/` albo samo `data`): Pozycje po `poseId`
  // z katalogu + strojenie `tune`, kurs wypieczony jak w App.jsx (`bakeOrientation`). Pętla, gdy Tor zamknięty.
  let clip, poseOf = null, span;
  if (seq === 'carve') {
    clip = carve({ period, facing: 'inface', pose });
    span = period;
  } else {
    const parsed = JSON.parse(fs.readFileSync(seq, 'utf8'));
    // lista z `/api/clips/` → `--slug` wybiera Tor, bez niego pierwszy
    const raw = Array.isArray(parsed) ? (parsed.find((r) => r.slug === arg('--slug', null)) ?? parsed[0]) : parsed;
    const data = raw.data ?? raw;
    poseOf = (c, i) => {
      const at = poseIdAt(c, i);
      const base = at ? ALL_POSES.find((p) => p.id === at.poseId) : null;
      if (at && !base) { console.error(`Tor używa Pozycji „${at.poseId}”, której nie ma w katalogu — podaj ją przez --poses`); process.exit(1); }
      if (!base) return pose;
      return at.tune ? applyOverrides(base, at.tune) : base;
    };
    clip = bakeOrientation(defineClip({ ...data, id: data.id ?? raw.slug ?? 'tor' }), poseOf);
    span = clipDuration(clip);
  }
  const n = Math.max(1, Math.round(span * fps));
  const dt = 1 / fps;
  const opts = { poseOf };
  // Droga spadania z prędkości wg orientacji (D7/D8 z `sky.js`), jak w Niebie.
  const speedAt = (t) => { const { a, b, frac } = posesAt(clip, t, pose, opts); return fallSpeed(orientationOf(a), orientationOf(b), frac); };
  const table = fallTable(speedAt, 0, span, dt);
  // Kamera-operator dogania flyera z opóźnieniem `lag` (stała czasowa, s); rozgrzewka jedno okrążenie,
  // żeby pętla zaczynała się już „w ruchu”.
  const k = 1 - Math.exp(-dt / lag);
  const follow = new THREE.Vector3();
  let first = true;
  const frameAt = (t) => {
    const s = sampleClip(clip, t, pose, opts);
    const { pose: animated, offset } = windIdle(s.pose ?? pose, t, { nawiew, turbulencja }, 0);
    const at = new THREE.Vector3(s.at.x + offset[0], s.at.y - FLIGHT_ALTITUDE + offset[1], s.at.z + offset[2]);
    if (first) { follow.copy(at); first = false; } else follow.lerp(at, k);
    return { t, s, animated, at, orientation: bodyQuat(animated, s.heading) };
  };
  if (clip.closed) for (let i = 0; i < n; i++) frameAt(i * dt); // rozgrzewka `follow` na pętli
  const frames = [];
  for (let i = 0; i < n; i++) {
    const f = frameAt(i * dt);
    frames.push({ t: f.t, at: f.at.toArray(), follow: follow.toArray(), fall: fallAt(table, f.t), orientation: f.orientation.toArray(), bones: posed(f.animated) });
  }
  write({ pose: poseId, seq, fps, period: span, closed: Boolean(clip.closed), scale, hips: hips.toArray(), rest, frames }, `${clip.label ?? clip.id} (${clip.closed ? 'pętla' : 'otwarty'}), ${n} klatek @${fps}, ${span.toFixed(2)} s, spadek ${fallAt(table, span).toFixed(1)} m`);
}
