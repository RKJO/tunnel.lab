/** The patterns on the drafts' shelf (`scripts/wzorzec.mjs`): every one flies its figure as the rules ask, with nobody left behind a line. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { defineClip } from '../../src/anim/clip.js';
import { CLEAR, patternLine, snakeFlight, tightest } from '../../src/anim/reference.js';
import { POSES } from '../../src/poses/index.js';
import { applyOverrides } from '../../src/poses/tunable.js';
import { askedOf, facingAlong, piecesOf } from './facing.mjs';

const SHELF = fileURLToPath(new URL('../../server/library/film-drafts/', import.meta.url));
const files = readdirSync(SHELF, { recursive: true }).filter((name) => /wzorzec_.*\.clips\.json$/.test(name)).sort();
const poseOf = (id) => POSES.find((p) => p.id === id);

test('wzorce z półki: osiem Snake\'ów, każdy leci swoją figurę i przechodzi całym ciałem za każdą linię', () => {
  const codes = files.map((name) => {
    const [raw] = JSON.parse(readFileSync(join(SHELF, name), 'utf8'));
    const clip = defineClip(raw);
    const { code } = raw.meta.source;
    assert.deepEqual(piecesOf(facingAlong(clip, poseOf), code).map((p) => p.text), askedOf(code), code);
    assert.ok(snakeFlight(clip), code);
    // One pattern for all of them: the figures differ in the body alone.
    assert.deepEqual(clip.waypoints.map(({ t, at }) => ({ t, at })), patternLine().waypoints.map(({ t, at }) => ({ t, at })), code);
    const { room } = tightest(clip, (c, i) => applyOverrides(poseOf(c.waypoints[i].poseId), c.waypoints[i].tune ?? {}));
    assert.ok(room > CLEAR, `${code}: ${room}`);
    return code;
  });
  assert.deepEqual(codes, ['S-1', 'S-2', 'S-3', 'S-4', 'S-5', 'S-6', 'S-7', 'S-8']);
});
