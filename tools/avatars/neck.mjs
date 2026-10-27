/**
 * Szyja i osadzenie kasku w gotowym pliku awatara (.glb) — bez przepuszczania modelu przez Blendera.
 *
 *   node tools/avatars/neck.mjs wejscie.glb wyjscie.glb [k=0.6] [góra=2.0] [niżej=0]
 *
 * 1. Grubsza szyja: wierzchołki skóry ciągnięte przez `mixamorig:Neck` odsuwa od osi szyi (Neck -> Head w pozie
 *    spoczynkowej) o k·waga. Tylko punkty bliżej osi niż 1,25 długości szyi i tylko od kołnierza do `góra` długości
 *    szyi nad jej nasadą (z wygaszaniem na końcach) — widoczna skóra pod tylną krawędzią kasku leży u części modeli
 *    wyraźnie nad stawem głowy, a kask (dalej od osi) zostaje nietknięty.
 * 2. Krótsza szyja (`niżej`, ułamek wzrostu): głowa z kaskiem schodzi wzdłuż osi szyi — wierzchołki o wagę głowy,
 *    staw `Head` (z dziećmi) razem z odwrotnymi macierzami wiązania. Kierunki kości się nie zmieniają, więc retarget
 *    (poza zerowa) działa bez zmian; skraca się tylko odcinek szyi.
 *
 * Reszta pliku — materiały, tekstury, kolejność danych — zostaje bajt w bajt; poprawiane są jeszcze min/max akcesorów
 * POSITION, których wymaga glTF. Po zmianie: `node scripts/glb-rig-check.mjs wyjscie.glb`.
 */
import fs from 'node:fs';

const [, , src, dst, kArg, topArg, lowerArg] = process.argv;
const K = Number(kArg ?? 0.6);
const TOP = Number(topArg ?? 2.0);
const LOWER = Number(lowerArg ?? 0);
const buf = fs.readFileSync(src);
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8;
const bin = Buffer.from(buf.subarray(binStart, binStart + buf.readUInt32LE(20 + jsonLen)));

const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const COMPS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function view(accIndex) {
  const acc = gltf.accessors[accIndex];
  const bv = gltf.bufferViews[acc.bufferView];
  const n = COMPS[acc.type];
  const size = SIZE[acc.componentType];
  return { acc, n, size, base: (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0), stride: bv.byteStride ?? n * size };
}
function read(v, i, c) {
  const o = v.base + i * v.stride + c * v.size;
  switch (v.acc.componentType) {
    case 5126: return bin.readFloatLE(o);
    case 5121: return v.acc.normalized ? bin.readUInt8(o) / 255 : bin.readUInt8(o);
    case 5123: return v.acc.normalized ? bin.readUInt16LE(o) / 65535 : bin.readUInt16LE(o);
    default: throw new Error(`componentType ${v.acc.componentType}`);
  }
}
const write = (v, i, c, x) => bin.writeFloatLE(x, v.base + i * v.stride + c * v.size);

const sub = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
// IBM kolumnowo: część liniowa L (L[r][c] = m[c*4+r]) i przesunięcie t
const linear = (m) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => m[c * 4 + r]));
const mul = (L, v) => L.map((row) => dot(row, v));
function inverse3(R) {
  const det = R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1]) - R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0])
    + R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0]);
  return [
    [(R[1][1] * R[2][2] - R[1][2] * R[2][1]) / det, (R[0][2] * R[2][1] - R[0][1] * R[2][2]) / det, (R[0][1] * R[1][2] - R[0][2] * R[1][1]) / det],
    [(R[1][2] * R[2][0] - R[1][0] * R[2][2]) / det, (R[0][0] * R[2][2] - R[0][2] * R[2][0]) / det, (R[0][2] * R[1][0] - R[0][0] * R[1][2]) / det],
    [(R[1][0] * R[2][1] - R[1][1] * R[2][0]) / det, (R[0][1] * R[2][0] - R[0][0] * R[2][1]) / det, (R[0][0] * R[1][1] - R[0][1] * R[1][0]) / det],
  ];
}

let moved = 0;
const done = new Set();
for (const node of gltf.nodes) {
  if (node.skin === undefined || node.mesh === undefined) continue;
  const skin = gltf.skins[node.skin];
  const nodeOf = (name) => gltf.nodes.findIndex((n) => n.name === name);
  const neckNode = nodeOf('mixamorig:Neck');
  const headNode = nodeOf('mixamorig:Head');
  const neck = skin.joints.indexOf(neckNode);
  const head = skin.joints.indexOf(headNode);
  if (neck < 0 || head < 0) continue;
  const ibm = view(skin.inverseBindMatrices);
  const ibmOf = (j) => Array.from({ length: 16 }, (_, c) => read(ibm, j, c));
  // początek kości w przestrzeni siatki: IBM·p = 0  =>  p = -L⁻¹·t
  const origin = (j) => { const m = ibmOf(j); return mul(inverse3(linear(m)), [-m[12], -m[13], -m[14]]); };
  const A = origin(neck);
  const B = origin(head);
  const axis = sub(B, A);
  const len2 = dot(axis, axis);
  const rMax = 1.25 * Math.sqrt(len2);
  const u = axis.map((x) => x / Math.sqrt(len2));

  // stawy głowy: Head i wszystkie jej dzieci (końcówka czubka głowy)
  const headSet = new Set();
  const collect = (ni) => { const j = skin.joints.indexOf(ni); if (j >= 0) headSet.add(j); (gltf.nodes[ni].children ?? []).forEach(collect); };
  collect(headNode);

  // wzrost w przestrzeni siatki: czubek głowy (końcówka) minus podeszwa (najniższy punkt poza kaskiem)
  let sole = Infinity;
  for (const prim of gltf.meshes[node.mesh].primitives) {
    if (!/helmet|visor/i.test(gltf.materials[prim.material]?.name ?? '')) sole = Math.min(sole, view(prim.attributes.POSITION).acc.min[1]);
  }
  const topJoint = skin.joints.indexOf(nodeOf('mixamorig:HeadTop_End'));
  const height = (topJoint >= 0 ? origin(topJoint)[1] : B[1]) - sole;
  const delta = u.map((x) => x * LOWER * height); // o tyle głowa schodzi (wzdłuż osi szyi)

  for (const prim of gltf.meshes[node.mesh].primitives) {
    const { POSITION, JOINTS_0, WEIGHTS_0 } = prim.attributes;
    if (POSITION === undefined || JOINTS_0 === undefined || done.has(POSITION)) continue;
    done.add(POSITION);
    const P = view(POSITION); const J = view(JOINTS_0); const W = view(WEIGHTS_0);
    const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.acc.count; i++) {
      const p = [read(P, i, 0), read(P, i, 1), read(P, i, 2)];
      let wNeck = 0, wHead = 0;
      for (let c = 0; c < 4; c++) {
        const j = read(J, i, c); const w = read(W, i, c);
        if (j === neck) wNeck += w;
        if (headSet.has(j)) wHead += w;
      }
      let changed = false;
      if (wNeck >= 0.05 && K) {
        const t = dot(sub(p, A), axis) / len2;
        const pt = A.map((a, c) => a + axis[c] * t);
        const r = sub(p, pt);
        if (Math.sqrt(dot(r, r)) <= rMax && t >= -0.4 && t <= TOP) {
          const fall = t < 0 ? 1 + t / 0.4 : t > TOP - 0.4 ? (TOP - t) / 0.4 : 1;
          const f = 1 + K * wNeck * fall;
          for (let c = 0; c < 3; c++) p[c] = pt[c] + r[c] * f;
          changed = true;
        }
      }
      if (wHead > 0 && LOWER) {
        for (let c = 0; c < 3; c++) p[c] -= delta[c] * wHead;
        changed = true;
      }
      if (changed) {
        for (let c = 0; c < 3; c++) write(P, i, c, p[c]);
        moved++;
      }
      for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], p[c]); max[c] = Math.max(max[c], p[c]); }
    }
    P.acc.min = min; P.acc.max = max;
  }

  if (LOWER) {
    // stawy głowy w dół o delta: IBM' = IBM·T(delta)  =>  t' = t + L·delta
    for (const j of headSet) {
      const m = ibmOf(j);
      const add = mul(linear(m), delta);
      for (let c = 0; c < 3; c++) write(ibm, j, 12 + c, m[12 + c] + add[c]);
    }
    // węzeł Head względem szyi: przesunięcie lokalne = L_neck(IBM)·(-delta)
    const local = mul(linear(ibmOf(neck)), delta.map((x) => -x));
    const hn = gltf.nodes[headNode];
    if (hn.matrix) for (let c = 0; c < 3; c++) hn.matrix[12 + c] += local[c];
    else hn.translation = (hn.translation ?? [0, 0, 0]).map((x, c) => x + local[c]);
  }
  console.log(`  szyja ${(Math.sqrt(len2) / height).toFixed(3)} wzrostu -> ${((Math.sqrt(len2) - LOWER * height) / height).toFixed(3)}`);
}

let json = Buffer.from(JSON.stringify(gltf), 'utf8');
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const head12 = Buffer.alloc(12);
head12.write('glTF', 0); head12.writeUInt32LE(2, 4);
head12.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(dst, Buffer.concat([head12, jh, json, bh, bin]));
console.log(`${src} -> ${dst}: k=${K}, góra=${TOP}, niżej=${LOWER}, zmienione wierzchołki: ${moved}`);
