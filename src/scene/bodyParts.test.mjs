import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BODY_PARTS, cuesFor, markerBones, partAt } from './bodyParts.js';
import { NODE_BONES } from './retarget.js';
import { BODY_PART, TUNABLE, TUNABLE_GROUPS } from '../poses/tunable.js';

const canon = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const bone = (x, y) => new THREE.Object3D().translateX(x).translateY(y);
const skeleton = (at) => Object.fromEntries(Object.entries(at).map(([node, [x, y]]) => [canon(NODE_BONES[node]), bone(x, y)]));

test('każdy staw z suwakiem da się kliknąć, w partii, w której stoją jego suwaki', () => {
  for (const control of TUNABLE.filter((c) => c.group)) {
    const parts = Object.values(BODY_PARTS).filter((p) => p.joints.includes(control.group));
    assert.equal(parts.length, 1, control.path);
    assert.ok(TUNABLE_GROUPS.find((g) => g.label === parts[0].group).controls.includes(control), control.path);
  }
  assert.ok(!Object.values(BODY_PARTS).some((p) => p.group === BODY_PART));
});

test('każdy punkt części ma kość w modelu', () => {
  for (const { nodes, sided } of Object.values(BODY_PARTS))
    for (const node of nodes.flatMap((n) => (sided ? [`${n}_left`, `${n}_right`] : [n]))) assert.ok(NODE_BONES[node], node);
});

test('klik bierze najbliższy staw; brakująca kość nie wygrywa', () => {
  const bones = skeleton({ shoulder_left: [0.2, 1.4], elbow_left: [0.5, 1.4], wrist_left: [0.75, 1.4], pelvis: [0, 1] });
  const at = (x, y) => partAt(bones, new THREE.Vector3(x, y, 0.05));
  assert.equal(at(0.47, 1.38), 'elbow');
  assert.equal(at(0.58, 1.42), 'elbow'); // przedramię przy łokciu
  assert.equal(at(0.7, 1.4), 'wrist');
  assert.equal(at(0.02, 1.05), 'pelvis');
  assert.equal(markerBones(bones, 'elbow').length, 1);
  assert.equal(markerBones(bones, 'knee').length, 0);
});

test('wskazówka pozycji trafia do części, o której mówi', () => {
  const partsOf = (cue) => Object.keys(BODY_PARTS).filter((p) => cuesFor(p, [cue]).length);
  assert.deepEqual(partsOf('Broda w górę, patrzysz przed siebie, nie w siatkę.'), ['head']);
  assert.deepEqual(partsOf('Ramiona na wysokości barków, łokcie zgięte pod kątem prostym.'), ['shoulder', 'elbow']);
  assert.deepEqual(partsOf('Kolana podciągnij do klatki.'), ['knee']);
  assert.deepEqual(partsOf('Ręce zsunięte w stronę bioder.'), ['shoulder']);
  assert.deepEqual(partsOf('Dłonie przed twarzą, na wysokości łokci — nie niżej.'), ['wrist']);
  assert.deepEqual(partsOf('Palce stóp wyciągnięte.'), ['ankle']);
});
