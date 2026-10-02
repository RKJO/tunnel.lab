import fs from 'node:fs';
import * as THREE from 'three';

/**
 * Wyciąga hierarchię kości z pliku GLB bez przeglądarki i bez GLTFLoadera.
 *
 * Interesuje nas wyłącznie graf węzłów i ich transformacje spoczynkowe — to
 * siedzi w chunku JSON, więc nie trzeba dekodować buforów binarnych. Dzięki
 * temu weryfikator może sprawdzić retarget na prawdziwym szkielecie Mixamo.
 */
/**
 * `sanitizeNames` odtwarza to, co robi GLTFLoader przy wczytaniu w przeglądarce:
 * przepuszcza nazwy węzłów przez PropertyBinding.sanitizeNodeName, przez co
 * `mixamorig:Hips` staje się `mixamorigHips`.
 *
 * Bez tego weryfikator sprawdzał zestaw nazw, którego przeglądarka nigdy nie
 * widzi — i przepuścił retarget, który w scenie nie trafiał w ani jedną kość,
 * a model stał w T-pozie.
 */
export function loadSkeletonFromGlb(path, { sanitizeNames = false } = {}) {
  const buf = fs.readFileSync(path);

  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error(`${path}: to nie jest plik GLB.`);

  const jsonLength = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8'));

  const objects = (gltf.nodes ?? []).map((n) => {
    const o = new THREE.Object3D();
    o.name = sanitizeNames
      ? THREE.PropertyBinding.sanitizeNodeName(n.name ?? '')
      : n.name ?? '';
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    if (n.matrix) {
      const m = new THREE.Matrix4().fromArray(n.matrix);
      m.decompose(o.position, o.quaternion, o.scale);
    }
    return o;
  });

  gltf.nodes?.forEach((n, i) => {
    for (const c of n.children ?? []) objects[i].add(objects[c]);
  });

  const roots = objects.filter((o) => !o.parent);
  const scene = new THREE.Object3D();
  roots.forEach((r) => scene.add(r));

  const byName = {};
  scene.traverse((o) => {
    if (o.name) byName[o.name] = o;
  });

  // `gltf` i `nodes` (indeks glTF -> Object3D) są dla glb-rig-check.mjs: skiny
  // i bryły otaczające siedzą w JSON-ie, a mapowanie indeksów trzeba mieć.
  return { scene, byName, gltf, nodes: objects };
}
