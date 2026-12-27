import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { closeUp, middleAt } from './beside.mjs';
import { loadCamera, viewOf } from './fixed-camera.mjs';

test('closeUp: film i szkic pokazują to samo miejsce w tym samym punkcie kadru', () => {
  for (const id of ['flyspot-ring', 'flyspot-sideline', 'flyspot-centreline']) {
    const view = viewOf(loadCamera(id));
    const place = new THREE.Vector3(0.3, 1.6, 0.5);
    const { take, view: camera } = closeUp(view, place, 640);
    const drawn = new THREE.PerspectiveCamera(camera.fov, 640 / 360, 0.05, 100);
    drawn.position.set(...camera.at);
    drawn.quaternion.set(...camera.turn);
    drawn.updateMatrixWorld();
    for (const [x, y, z, near] of [[0, 0, 0, 0.5], [0.3, 0.2, 0, 14], [-0.2, -0.5, 0.2, 14]]) {
      const point = place.clone().add(new THREE.Vector3(x, y, z));
      const pixel = view.toPicture(point);
      const film = take.map(([a, b, c]) => a * pixel[0] + b * pixel[1] + c);
      const at = point.project(drawn);
      const draft = [320 * (1 + at.x), 180 * (1 - at.y)];
      // The lens bends straight lines, a cut out of the film does not unbend them: away from his middle they part a little.
      assert.ok(Math.hypot(film[0] - draft[0], film[1] - draft[1]) < near, `${id} ${[x, y, z]}: ${film.map(Math.round)} i ${draft.map(Math.round)}`);
    }
  }
});

test('closeUp: czego kamera nie widzi, tego nie ma w kadrze', () => {
  const view = viewOf(loadCamera('flyspot-centreline'));
  assert.equal(closeUp(view, view.at.clone().add(new THREE.Vector3(-1, 0, 0.3)), 640), null); // behind it
});

test('middleAt: jedzie za flyerem równo, bez podskakiwania na pojedynczym złym punkcie', () => {
  const rows = Array.from({ length: 41 }, (_, k) => ({ t: k / 20, x: k / 20, y: 1.5 + (k === 20 ? 0.6 : 0), z: 0 }));
  const { x, y } = middleAt(rows, 1);
  assert.ok(Math.abs(x - 1) < 1e-6 && Math.abs(y - 1.5) < 0.11, `${x}, ${y}`);
});
