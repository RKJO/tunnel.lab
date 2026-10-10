/**
 * Kontrola, czy nowy model postaci (.glb) da się podmienić w `public/models/`
 * BEZ zmian w kodzie pozowania — i co dokładnie trzeba przestroić, jeśli nie.
 *
 *   node scripts/glb-rig-check.mjs [plik.glb]      # domyślnie public/models/flyer-tunnel-black.glb
 *
 * Czego pilnuje (kolejno):
 *
 *  1. KOŚCI — czy każda kość, której szuka `retarget.js` (JOINT_BONES +
 *     końcówki, a z nich też to, czego używa `Flyer.jsx`: Hips, Head,
 *     HeadTop_End, LeftFoot, LeftToeBase), jest w skinie modelu. Sprawdza
 *     DOKŁADNIE tak, jak robi to przeglądarka: nazwy po `sanitizeNodeName`
 *     (`mixamorig:Hips` -> `mixamorigHips`), potem `boneOf`. Wyłapuje też
 *     najczęstszą pułapkę Mixamo: prefiks `mixamorig1:` / `mixamorig2:` po
 *     kilkukrotnym wgraniu postaci — wtedy brakuje WSZYSTKICH kości naraz.
 *  2. HIERARCHIA — `applyPoseToBones` zakłada, że rodzic kości jest dokładnie
 *     kością rodzica ze stawu (bez kości pośrednich, np. twist). Pośrednia kość
 *     ze swoim obrotem spoczynkowym przekręciłaby całą kończynę.
 *  3. UKŁAD — poza liczona jest w przestrzeni modelu (+X w lewo postaci, +Y
 *     w górę, +Z przód), więc model musi tak stać. Skala Armature jest
 *     absorbowana (Flyer normalizuje do FLYER_HEIGHT), nieuniformowa skala
 *     na kościach — nie.
 *  4. DŁUGOŚCI — segmenty z pozycji spoczynkowych (Hips -> LeftUpLeg ->
 *     LeftLeg -> LeftFoot -> LeftToeBase itd.) po normalizacji do FLYER_HEIGHT,
 *     porównane z `SEG` z segments.js, plus gotowa propozycja nowych wartości.
 *     Długości nóg odpowiadają za stopy w siatce, ramion za zasięg przy szybie.
 *  5. WAGA — trójkąty, tekstury, kompresja (Draco/meshopt/KTX2).
 *
 * Kod wyjścia: 1, gdy brakuje kości / jest zła hierarchia / zły układ osi
 * (podmiana wymaga zmian w kodzie lub w pliku); 0 w pozostałych przypadkach.
 * Rozjazd długości segmentów NIE zmienia kodu wyjścia — to strojenie `SEG`,
 * a nie awaria.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { loadSkeletonFromGlb } from './glb-skeleton.mjs';
import {
  NODE_BONES,
  JOINT_BONES,
  ROOT_BONE,
  boneOf,
  collectBones,
  applyPoseToBones,
} from '../src/scene/retarget.js';
import { JOINTS } from '../src/poses/joints.js';
import { SEG } from '../src/scene/segments.js';
import { FLYER_HEIGHT } from '../src/scene/dimensions.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] ?? path.join(HERE, '..', 'public', 'models', 'flyer-tunnel-black.glb');

/** Tolerancja rozjazdu segmentu: powyżej obu progów naraz raportujemy "PRZESTROIĆ". */
const TOL_REL = 0.05;
const TOL_ABS = 0.012; // m

const canon = (n) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
const fmt = (v, d = 3) => v.toFixed(d).replace('.', ',');
const issues = []; // wszystko, co wymaga zmian w kodzie/pliku
const warns = [];

const { scene, gltf, nodes } = loadSkeletonFromGlb(file, { sanitizeNames: true });
scene.updateMatrixWorld(true);

/* --- 0. Co to za plik --- */

const skinJoints = new Set();
for (const skin of gltf.skins ?? []) for (const j of skin.joints) skinJoints.add(j);
// W przeglądarce GLTFLoader robi z węzłów skina `Bone` — retarget.collectBones
// polega na `isBone`, więc tu robimy to samo, żeby widział to, co przeglądarka.
for (const j of skinJoints) nodes[j].isBone = true;

console.log(`\n=== ${path.relative(process.cwd(), file)} ===`);
console.log(
  `rozmiar ${fmt(fs.statSync(file).size / 1e6, 2)} MB | skiny ${gltf.skins?.length ?? 0} | ` +
    `kości w skinie ${skinJoints.size} | animacje ${gltf.animations?.length ?? 0}`
);
if (skinJoints.size === 0) {
  console.log('BRAK SKINA — model nie ma rigu, retarget nie ma czego pozować.');
  process.exit(1);
}

/* --- 1. Kości --- */

const required = [...new Set(Object.values(NODE_BONES))];
const bones = collectBones(scene);
const missing = required.filter((n) => !boneOf(bones, n));

console.log(`\n[1] KOŚCI: ${required.length - missing.length}/${required.length} wymaganych znalezionych`);
if (missing.length) {
  const hips = Object.values(bones).find((b) => canon(b.name).endsWith('hips'));
  const prefix = hips ? canon(hips.name).slice(0, -'hips'.length) : null;
  const expected = canon(ROOT_BONE).slice(0, -'hips'.length);
  const renamable =
    prefix !== null && prefix !== expected
      ? missing.filter((n) => bones[prefix + canon(n).slice(expected.length)])
      : [];
  // Sam prefiks wygląda na przyczynę dopiero, gdy tłumaczy większość braków
  // (`mixamorig1:`); inaczej to po prostu inny schemat nazw (Rigify `DEF-*`).
  if (renamable.length > missing.length / 2) {
    issues.push(`prefiks kości to "${prefix}", retarget oczekuje "${expected}" (${renamable.length}/${missing.length} brakujących pasuje po zmianie prefiksu)`);
    console.log(`  Prefiks modelu: "${prefix}" zamiast "${expected}". Najprościej: zmienić nazwy kości (Blender: Rename / skrypt po JSON-ie GLB) albo wgrać postać do Mixamo od zera.`);
  } else {
    issues.push(`brakuje ${missing.length} kości`);
    console.log(`  Brakuje: ${missing.join(', ')}`);
    const names = [...skinJoints].map((j) => nodes[j].name);
    console.log(`  Kości w modelu (${names.length}): ${names.slice(0, 40).join(', ')}${names.length > 40 ? ', …' : ''}`);
    // Same końcówki (HeadTop_End, palec środkowy, ToeBase) = rig jest, brakuje
    // kości-dzieci, na których siadają uchwyty i kierunek głowy/dłoni/stopy.
    const joints = new Set(Object.values(JOINT_BONES));
    if (missing.every((n) => !joints.has(n))) {
      console.log('  Brakują tylko kości końcowych — dodaj w Blenderze kość-dziecko o tej nazwie (HeadTop_End nad czubkiem głowy), bez wag.');
    } else {
      console.log('  Rozwiązanie: rig w nazewnictwie Mixamo (np. Tripo `spec: mixamo`), przemianowanie kości (Blender / skrypt po JSON-ie GLB) albo mapa nazw w JOINT_BONES/TIP_JOINT_BONES (retarget.js).');
    }
  }
}
const mapped = new Set(required.map((n) => boneOf(bones, n)).filter(Boolean));
const unmapped = [...skinJoints].filter((j) => !mapped.has(nodes[j]));
console.log(`  Kości w skinie nieużywane przez retarget: ${unmapped.length} (palce, końcówki — zostają w pozie spoczynkowej)`);

/* --- 2. Hierarchia --- */

const badParents = [];
for (const { name, parent } of JOINTS) {
  if (!parent || !JOINT_BONES[name] || !JOINT_BONES[parent]) continue;
  const bone = boneOf(bones, JOINT_BONES[name]);
  const parentBone = boneOf(bones, JOINT_BONES[parent]);
  if (bone && parentBone && bone.parent !== parentBone) {
    badParents.push(`${bone.name} <- ${bone.parent?.name ?? '?'} (oczekiwane ${parentBone.name})`);
  }
}
console.log(
  `\n[2] HIERARCHIA: ${badParents.length ? 'ROZJAZD' : missing.length ? 'sprawdzona dla znalezionych kości' : 'zgodna z drzewem stawów'}`
);
if (badParents.length) {
  issues.push('kości pośrednie między stawami (rodzic inny niż w JOINTS)');
  badParents.forEach((b) => console.log(`  ${b}`));
}

/* --- 3. Układ i skala --- */

const P = {}; // nazwa kości z Mixamo -> pozycja świata (m, po skali Armature)
for (const n of required) {
  const b = boneOf(bones, n);
  if (b) P[n.replace(/^mixamorig:/, '')] = b.getWorldPosition(new THREE.Vector3());
}
const hipsBone = boneOf(bones, ROOT_BONE);
console.log('\n[3] UKŁAD I SKALA');
if (hipsBone) {
  const armature = hipsBone.parent;
  const ws = hipsBone.parent ? hipsBone.parent.getWorldScale(new THREE.Vector3()) : new THREE.Vector3(1, 1, 1);
  const q = hipsBone.parent?.getWorldQuaternion(new THREE.Quaternion());
  const e = q ? new THREE.Euler().setFromQuaternion(q) : null;
  console.log(
    `  Rodzic Hips: "${armature?.name ?? '-'}", skala świata ${[ws.x, ws.y, ws.z].map((v) => fmt(v, 4)).join(' / ')}` +
      (e ? `, obrót ${[e.x, e.y, e.z].map((v) => fmt(THREE.MathUtils.radToDeg(v), 1)).join(' / ')}°` : '')
  );
  // Skala na kościach (poza Armature) psuje worldPos/worldQuat w retarget.js.
  const scaled = [...mapped].filter((b) => Math.abs(b.scale.x - 1) > 1e-4 || Math.abs(b.scale.y - 1) > 1e-4 || Math.abs(b.scale.z - 1) > 1e-4);
  if (scaled.length) {
    issues.push(`skala ≠ 1 na ${scaled.length} kościach (retarget ignoruje skalę węzłów): ${scaled.slice(0, 3).map((b) => b.name).join(', ')}…`);
    console.log(`  SKALA NA KOŚCIACH: ${scaled.length} (np. ${scaled[0].name} = ${scaled[0].scale.toArray().map((v) => fmt(v, 3)).join('/')})`);
  }
  if (Math.max(ws.x, ws.y, ws.z) / Math.min(ws.x, ws.y, ws.z) > 1.001) {
    issues.push('nieuniformowa skala Armature');
  }
}

const have = (...ks) => ks.every((k) => P[k]);
if (have('Hips', 'Head', 'LeftFoot', 'LeftUpLeg', 'RightUpLeg', 'LeftToeBase')) {
  const upOk = P.Head.y > P.Hips.y && P.Hips.y > P.LeftFoot.y;
  const leftOk = P.LeftUpLeg.x > P.RightUpLeg.x;
  const fwd = P.LeftToeBase.z - P.LeftFoot.z;
  const fwdOk = fwd > 0;
  console.log(`  +Y w górę: ${upOk ? 'OK' : 'NIE'} | lewa strona postaci = +X: ${leftOk ? 'OK' : 'NIE'} | twarz/stopy w +Z: ${fwdOk ? 'OK' : 'NIE'}`);
  if (!upOk) issues.push('model nie stoi głową w +Y');
  if (!leftOk) issues.push('lewa strona postaci nie jest +X (model odwrócony?)');
  if (!fwdOk) issues.push('stopy nie wskazują +Z (model patrzy w inną stronę)');
}

/*
 * TEST POZY ZEROWEJ. Najpewniejszy sprawdzian układu: stawiamy model prawdziwym
 * `applyPoseToBones` w pozie zerowej i patrzymy, dokąd w ŚWIECIE celują kończyny.
 * Retarget liczy w układzie rodzica bioder (Armature), nie świata — Armature
 * obrócony względem świata (typowe dla eksportu z Blendera/FBX: ±90° wokół X)
 * obraca wtedy całą pozę, mimo że model w spoczynku stoi prosto.
 */
function zeroPoseErrors() {
  const fresh = loadSkeletonFromGlb(file, { sanitizeNames: true });
  for (const skin of fresh.gltf.skins ?? []) for (const j of skin.joints) fresh.nodes[j].isBone = true;
  const fb = collectBones(fresh.scene);
  applyPoseToBones(fb, { body: { pitch: 0, yaw: 0, roll: 0 }, joints: {} });
  fresh.scene.updateMatrixWorld(true);
  const at = (n) => boneOf(fb, `mixamorig:${n}`)?.getWorldPosition(new THREE.Vector3());
  const down = new THREE.Vector3(0, -1, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const limbs = [
    ['LeftArm', 'LeftForeArm', down],
    ['LeftForeArm', 'LeftHand', down],
    ['RightArm', 'RightForeArm', down],
    ['LeftUpLeg', 'LeftLeg', down],
    ['LeftLeg', 'LeftFoot', down],
    ['RightUpLeg', 'RightLeg', down],
    ['Spine1', 'Spine2', up],
    ['Neck', 'Head', up],
  ];
  return limbs
    .map(([a, b, want]) => (at(a) && at(b) ? [`${a}→${b}`, at(b).sub(at(a)).normalize().angleTo(want)] : null))
    .filter(Boolean)
    .map(([n, rad]) => [n, THREE.MathUtils.radToDeg(rad)]);
}
if (Object.values(JOINT_BONES).every((n) => boneOf(bones, n)) && !badParents.length) {
  const errs = zeroPoseErrors();
  const worst = errs.reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0]);
  console.log(`  Poza zerowa przez applyPoseToBones: największy błąd kierunku kończyny ${fmt(worst[1], 1)}°${worst[1] > 2 ? ` (${worst[0]})` : ''}`);
  if (worst[1] > 2) {
    issues.push(
      `po pozie zerowej kończyny celują ${fmt(worst[1], 1)}° od oczekiwanego kierunku — układ rodzica Hips ≠ układ świata (obrót Armature/root w pliku). Naprawa: w Blenderze Ctrl+A → All Transforms przed eksportem, albo w Flyer.jsx wyzerować obrót rodzica Hips względem świata`
    );
  }
}

if (have('LeftArm', 'LeftForeArm', 'LeftHand')) {
  const d = P.LeftForeArm.clone().sub(P.LeftArm).normalize();
  const below = THREE.MathUtils.radToDeg(Math.asin(-d.y));
  const stance = below < 15 ? 'T-poza' : below < 60 ? 'A-poza' : 'ręce przy ciele';
  console.log(`  Poza spoczynkowa: ręce ${fmt(below, 1)}° poniżej poziomu → ${stance} (retarget liczy poprawkę z modelu, więc obie działają)`);
}

// Flyer.jsx: góra = HeadTop_End, a gdy go brak — Head (patrz useMemo w Flyer).
if ((P.HeadTop_End || P.Head) && P.LeftToeBase) {
  const measured = (P.HeadTop_End ?? P.Head).y - P.LeftToeBase.y;
  const factor = FLYER_HEIGHT / measured;
  console.log(`  Wysokość ${P.HeadTop_End ? 'HeadTop_End' : 'Head (brak HeadTop_End)'}–LeftToeBase: ${fmt(measured)} m → Flyer przeskaluje ×${fmt(factor, 3)} do ${FLYER_HEIGHT} m`);

  /* --- 4. Długości segmentów --- */

  const dist = (a, b) => P[a].distanceTo(P[b]) * factor;
  const dy = (a, b) => (P[a].y - P[b].y) * factor;
  const dx = (a, b) => Math.abs(P[a].x - P[b].x) * factor;

  // Podeszwa = najniższy punkt siatki skinowanej (bryła z accessora POSITION).
  let floorY = null;
  nodes.forEach((n, i) => {
    const node = gltf.nodes[i];
    if (node.mesh === undefined) return;
    for (const prim of gltf.meshes[node.mesh].primitives) {
      const acc = gltf.accessors[prim.attributes.POSITION];
      // Skwantyzowane (KHR_mesh_quantization, meshopt) pozycje to liczby całkowite
      // z mnożnikiem na węźle — min/max z accessora nie są wtedy w metrach.
      if (!acc?.min || !acc?.max || acc.componentType !== 5126) continue;
      const m = n.matrixWorld;
      for (const x of [acc.min[0], acc.max[0]])
        for (const y of [acc.min[1], acc.max[1]])
          for (const z of [acc.min[2], acc.max[2]]) {
            const wy = new THREE.Vector3(x, y, z).applyMatrix4(m).y;
            floorY = floorY === null ? wy : Math.min(floorY, wy);
          }
    }
  });

  const rows = [
    ['hipSpan', 'Hips → LeftUpLeg (w poprzek)', SEG.hipSpan, have('Hips', 'LeftUpLeg') && dx('Hips', 'LeftUpLeg')],
    ['hipDrop', 'Hips → LeftUpLeg (w dół)', SEG.hipDrop, have('Hips', 'LeftUpLeg') && dy('Hips', 'LeftUpLeg')],
    ['thigh', 'LeftUpLeg → LeftLeg', SEG.thigh, have('LeftUpLeg', 'LeftLeg') && dist('LeftUpLeg', 'LeftLeg')],
    ['shin', 'LeftLeg → LeftFoot', SEG.shin, have('LeftLeg', 'LeftFoot') && dist('LeftLeg', 'LeftFoot')],
    [
      'ankleDrop',
      'LeftFoot → podeszwa (min. Y siatki)',
      SEG.ankleDrop,
      floorY !== null && P.LeftFoot && (P.LeftFoot.y - floorY) * factor, // brak, gdy geometria skwantyzowana
    ],
    ['upperArm', 'LeftArm → LeftForeArm', SEG.upperArm, have('LeftArm', 'LeftForeArm') && dist('LeftArm', 'LeftForeArm')],
    ['forearm', 'LeftForeArm → LeftHand', SEG.forearm, have('LeftForeArm', 'LeftHand') && dist('LeftForeArm', 'LeftHand')],
    ['hand', 'LeftHand → LeftHandMiddle1', SEG.hand, have('LeftHand', 'LeftHandMiddle1') && dist('LeftHand', 'LeftHandMiddle1')],
    ['shoulderSpan', 'Spine2 → LeftArm (w poprzek)', SEG.shoulderSpan, have('Spine2', 'LeftArm') && dx('Spine2', 'LeftArm')],
    ['torso', 'Hips → Neck (w górę)', SEG.torso, have('Hips', 'Neck') && dy('Neck', 'Hips')],
    ['neck', 'Neck → Head', SEG.neck, have('Neck', 'Head') && dist('Neck', 'Head')],
    ['headRadius', 'Head → HeadTop_End ÷ 2', SEG.headRadius, have('Head', 'HeadTop_End') && dist('Head', 'HeadTop_End') / 2],
  ];

  console.log('\n[4] DŁUGOŚCI SEGMENTÓW (po normalizacji do FLYER_HEIGHT, metry)');
  console.log('  segment        SEG      model    różnica   rel.     co mierzymy');
  const proposal = [];
  for (const [key, what, seg, val] of rows) {
    if (typeof val !== 'number') {
      console.log(`  ${key.padEnd(13)} ${fmt(seg).padStart(6)}   (brak danych)  ${what}`);
      continue;
    }
    const diff = val - seg;
    const rel = diff / seg;
    const off = Math.abs(rel) > TOL_REL && Math.abs(diff) > TOL_ABS;
    if (off) proposal.push([key, val]);
    console.log(
      `  ${key.padEnd(13)} ${fmt(seg).padStart(6)}  ${fmt(val).padStart(7)}  ${(diff >= 0 ? '+' : '') + fmt(diff)}`.padEnd(51) +
        `${(rel >= 0 ? '+' : '') + fmt(rel * 100, 1)}%`.padStart(8) + `   ${off ? 'PRZESTROIĆ ' : ''}${what}`
    );
  }

  // Wysokość bioder nad podłogą — to ona decyduje o stopach w siatce.
  const get = (k) => rows.find((r) => r[0] === k)[3];
  const legs = ['hipDrop', 'thigh', 'shin', 'ankleDrop'].map(get);
  if (legs.every((v) => typeof v === 'number')) {
    const model = legs.reduce((a, b) => a + b, 0);
    const code = SEG.hipDrop + SEG.thigh + SEG.shin + SEG.ankleDrop;
    const cm = (model - code) * 100;
    console.log(
      `  Biodra nad podłogą (hipDrop+thigh+shin+ankleDrop): SEG ${fmt(code)} m, model ${fmt(model)} m, ` +
        `różnica ${fmt(cm, 1)} cm — ` +
        (Math.abs(cm) < 0.5
          ? 'stopy stoją na siatce.'
          : cm > 0
            ? 'nogi modelu dłuższe niż w rigu: Flyer.jsx podniesie model o tyle (podeszwa na siatce, biodra modelu nad stawem rigu).'
            : 'nogi modelu krótsze niż w rigu: Flyer.jsx opuści model o tyle (podeszwa na siatce, biodra modelu pod stawem rigu).')
    );
  }
  if (proposal.length) {
    console.log('\n  Propozycja zmian w src/scene/segments.js (SEG):');
    proposal.forEach(([k, v]) => console.log(`    ${k}: ${fmt(v)},   // było ${fmt(SEG[k])}`));
    console.log('  Uwaga: spineSeg, clavicleX/Y liczą się z torso/shoulderSpan — przelicz je razem z nimi; potem `npm run verify`.');
  } else {
    console.log('  Wszystkie segmenty w tolerancji — SEG bez zmian.');
  }
}

/* --- 5. Waga --- */

let tris = 0;
let verts = 0;
for (const mesh of gltf.meshes ?? []) {
  for (const prim of mesh.primitives) {
    const pos = gltf.accessors[prim.attributes.POSITION]?.count ?? 0;
    verts += pos;
    tris += (prim.indices !== undefined ? gltf.accessors[prim.indices].count : pos) / 3;
  }
}
const images = (gltf.images ?? []).map((im) => {
  const bv = gltf.bufferViews?.[im.bufferView];
  return `${im.mimeType ?? im.uri?.slice(0, 20) ?? '?'} ${bv ? fmt(bv.byteLength / 1e3, 0) + ' kB' : ''}`;
});
const ext = gltf.extensionsUsed ?? [];
console.log(`\n[5] WAGA: ${Math.round(tris)} trójkątów, ${verts} wierzchołków, tekstur ${images.length}${images.length ? ` (${images.join('; ')})` : ''}`);
console.log(`  Kompresja: geometria ${ext.includes('KHR_draco_mesh_compression') ? 'Draco' : ext.includes('EXT_meshopt_compression') ? 'meshopt' : 'brak'}, tekstury ${ext.includes('KHR_texture_basisu') ? 'KTX2' : 'brak'}`);
if (ext.includes('KHR_draco_mesh_compression') || ext.includes('EXT_meshopt_compression')) {
  warns.push('geometria skompresowana — useGLTF wymaga dekodera (Draco/meshopt) w Flyer.jsx; sprawdź czy działa na telefonie');
}

/* --- Werdykt --- */

console.log('\n=== WERDYKT ===');
if (issues.length) {
  console.log('Podmiana WYMAGA zmian poza samym plikiem:');
  issues.forEach((i) => console.log(`  - ${i}`));
} else {
  console.log('Kości, hierarchia i układ osi zgodne z retarget.js — podmiana pliku działa bez zmian w kodzie pozowania.');
}
warns.forEach((w) => console.log(`  uwaga: ${w}`));
process.exit(issues.length ? 1 : 0);
