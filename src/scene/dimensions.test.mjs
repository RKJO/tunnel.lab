import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAMBER, HALL } from './dimensions.js';

// Kamera Swobodna stoi 10 m od osi (`VIEWS.free` w CameraRig.jsx), Góra 7,2 m nad siatką.
const FREE_CAMERA = 10;

test('hala: ściany za kamerą Swobodną, sufit nad kamerą Góra, panele pod sufitem', () => {
  const apothem = HALL.radius * Math.cos(Math.PI / HALL.sides);
  assert.ok(apothem > FREE_CAMERA + 2, `apotema ${apothem.toFixed(2)} m`);
  assert.ok(HALL.height > 7.2 + 1);
  assert.ok(HALL.panelY + HALL.panelH / 2 < HALL.height);
  // Dyfuzor nad szybą: zaczyna się tuż za pierścieniem komory i rozszerza do sufitu.
  assert.ok(HALL.shaft.topRadius > CHAMBER.ringRadius + 0.5);
  assert.ok(HALL.shaft.topRadius < apothem / 2);
});
