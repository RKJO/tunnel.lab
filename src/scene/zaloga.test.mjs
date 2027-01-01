import test from 'node:test';
import assert from 'node:assert/strict';
import { CREW, crewPose } from './zaloga.js';
import { END, EXIT } from './skok.js';

test('skoczkowie w kabinie: stoją wewnątrz, nie na drodze wychodzącego, a ruszają się bez przeskoków', () => {
  for (const who of CREW) {
    const [x, z] = who.at;
    assert.ok(x > 0.3 && x < 4 && Math.abs(z) < 0.6, `${who.id} poza przejściem`);
    assert.ok(Math.hypot(x + 0.16, z + 0.4) > 0.75, `${who.id} stoi na Skydiverze`);
    let prev = null;
    for (let T = 0; T <= END; T += 1 / 60) {
      const now = crewPose(who, T);
      const knee = now.pose.joints.left?.knee?.bend ?? now.pose.joints.knee.bend;
      if (prev) {
        assert.ok(Math.abs(now.lean - prev.lean) < 0.5 && Math.abs(now.turn - prev.turn) < 0.5, `${who.id} T=${T}`);
        assert.ok(Math.abs(knee - prev.knee) < 1, `${who.id} kolano T=${T}`);
      }
      prev = { ...now, knee };
    }
  }
  const [next] = CREW;
  assert.ok(crewPose(next, EXIT + 1.5).lean > crewPose(next, EXIT - 0.5).lean + 2, 'następny wychyla się za wychodzącym');
});
