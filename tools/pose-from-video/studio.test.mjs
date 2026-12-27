import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraSpan, missingSeconds, segmentsArg } from './pipeline.mjs';
import { catalogFor, clipTime, draftSettings, filmAddress, filmSection, health, inWork, refusal, status, surety } from './studio.mjs';
import { POSES } from '../../src/poses/index.js';
import { poseToJSON } from '../../src/poses/schema.js';
import { startPlan } from './start.mjs';

test('refusal: only this computer, only under a local name, changes only from the studio page', () => {
  const ok = { method: 'POST', remote: '127.0.0.1', host: 'localhost:5174', origin: 'http://localhost:5174' };
  assert.equal(refusal(ok), null);
  assert.equal(refusal({ ...ok, remote: '::1', host: '[::1]:5174', origin: 'http://[::1]:5174' }), null);
  assert.equal(refusal({ ...ok, method: 'GET', origin: undefined }), null);
  // A phone on the same network, the dev server reached under another name, another site in the browser.
  assert.match(refusal({ ...ok, remote: '192.168.0.17' }), /komputera/);
  assert.match(refusal({ ...ok, host: 'evil.example:5174', origin: 'http://evil.example:5174' }), /localhost/);
  assert.match(refusal({ ...ok, origin: 'https://evil.example' }), /tej aplikacji/);
  assert.match(refusal({ ...ok, origin: undefined }), /tej aplikacji/);
});

test('refusal: the queue routes (list, cancel, move) follow the same rules', () => {
  const ok = { remote: '127.0.0.1', host: 'localhost:5174', origin: 'http://localhost:5174' };
  for (const method of ['GET', 'DELETE', 'POST']) {
    assert.equal(refusal({ ...ok, method }), null);
    assert.match(refusal({ ...ok, method, remote: '192.168.0.17' }), /komputera/);
  }
  for (const method of ['DELETE', 'POST']) {
    assert.match(refusal({ ...ok, method, origin: 'https://evil.example' }), /tej aplikacji/);
    assert.match(refusal({ ...ok, method, origin: undefined }), /tej aplikacji/);
  }
});

test('inWork: every spelling of an address into the work directory, and nothing else', () => {
  for (const url of [
    '/tools/pose-from-video/work/studio/ab12cd34/film.mp4',
    '/@fs/home/someone/repo/tools/pose-from-video/work/insta/film.mp4?raw',
    '/tools/pose-from-video//work/film.mp4',
    '/tools/pose-from-video/./w%6Frk/film.mp4',
    '/tools/pose-from-video/venv/../work/film.mp4',
    '/tools/%zz',
  ]) {
    assert.equal(inWork(url), true, url);
  }
  for (const url of ['/', '/src/main.jsx', '/tools/pose-from-video/studio.mjs', '/local/video/films/ab12cd34']) {
    assert.equal(inWork(url), false, url);
  }
});

test('filmSection: a section of a long film as typed, or the whole film', () => {
  assert.equal(clipTime('3:56:10'), 14170);
  assert.equal(clipTime(' 236:10 '), 14170);
  assert.equal(clipTime('14170.5'), 14170.5);
  assert.equal(clipTime(''), null);
  assert.throws(() => clipTime('3:60:10'), /nie czas/);
  assert.throws(() => clipTime('pół godziny'), /nie czas/);
  assert.deepEqual(filmSection({ from: '3:56:10', to: '3:56:38' }), { start: 14170, end: 14198 });
  assert.equal(filmSection({}), null);
  assert.equal(filmSection({ from: ' ', to: '' }), null);
  assert.throws(() => filmSection({ from: '3:56:10' }), /oba czasy/);
  assert.throws(() => filmSection({ from: '3:56:38', to: '3:56:10' }), /po jego początku/);
  assert.throws(() => filmSection({ from: '0', to: '10:01' }), /10 minut/);
});

test('filmAddress: single films on Instagram and YouTube, nothing else', () => {
  for (const url of [
    'https://www.instagram.com/p/DfgpdmFvSm8/',
    'https://www.instagram.com/reel/DfPGcMFtRTM/?igsh=abc',
    'https://www.instagram.com/someone/reel/DfPGcMFtRTM/',
    'https://www.youtube.com/watch?v=W_gkJxJ_eFM',
    'https://youtu.be/W_gkJxJ_eFM',
    '  https://m.youtube.com/shorts/abc-123  ',
  ]) {
    assert.equal(filmAddress(url), new URL(url.trim()).href);
  }
  assert.throws(() => filmAddress('rolka z wczoraj'), /adres/);
  assert.throws(() => filmAddress('https://www.instagram.com/someone/'), /jednego filmu/);
  assert.throws(() => filmAddress('https://www.youtube.com/playlist?list=PL123'), /jednego filmu/);
  assert.throws(() => filmAddress('https://www.youtube.com/watch'), /jednego filmu/);
  // Not a film site, not https, a look-alike host, a name every object has.
  assert.throws(() => filmAddress('https://192.168.0.1/p/abc/'), /Instagrama i YouTube/);
  assert.throws(() => filmAddress('http://www.instagram.com/p/abc/'), /Instagrama i YouTube/);
  assert.throws(() => filmAddress('https://instagram.com.evil.example/p/abc/'), /Instagrama i YouTube/);
  assert.throws(() => filmAddress('https://constructor/p/abc/'), /Instagrama i YouTube/);
  assert.throws(() => filmAddress('file:///etc/passwd'), /Instagrama i YouTube/);
});

test('segmentsArg: seconds and a pose slug, in the form draft.mjs parses', () => {
  const segments = [
    { from: 0.5, to: 9, label: 'belly-neutral' },
    { from: 12.3000001, to: 15.5, label: 'back-neutral-wideo-W_gkJxJ_eFM' },
  ];
  assert.equal(segmentsArg(segments), '0.5-9:belly-neutral,12.3-15.5:back-neutral-wideo-W_gkJxJ_eFM');
  assert.throws(() => segmentsArg([]), /co najmniej jeden/);
  assert.throws(() => segmentsArg([{ from: 3, to: 3, label: 'belly-neutral' }]), /koniec po początku/);
  assert.throws(() => segmentsArg([{ from: '1', to: 3, label: 'belly-neutral' }]), /koniec po początku/);
  assert.throws(() => segmentsArg([{ from: 1, to: 3, label: 'a:b,1-2' }]), /Pozycji/);
  assert.throws(() => segmentsArg([{ from: 1, to: 3 }]), /Pozycji/);
});

test('missingSeconds: whole seconds the segments touch, minus what is already detected', () => {
  const segments = [{ from: 0.5, to: 3 }, { from: 2.5, to: 4.2 }, { from: 9, to: 10 }];
  assert.deepEqual(missingSeconds(segments, new Set()), { seconds: [0, 1, 2, 3, 4, 9], ranges: '0-5,9-10' });
  assert.deepEqual(missingSeconds(segments, new Set([1, 2, 9])), { seconds: [0, 3, 4], ranges: '0-1,3-5' });
  assert.deepEqual(missingSeconds(segments, new Set([0, 1, 2, 3, 4, 9])), { seconds: [], ranges: null });
});

test('cameraSpan: one run from the first segment to the last, again only when they reach outside it', () => {
  const segments = [{ from: 18.8, to: 22.1 }, { from: 14.4, to: 17.2 }];
  assert.deepEqual(cameraSpan(segments, null), [14, 23]);
  assert.equal(cameraSpan(segments, [14, 23]), null);
  assert.equal(cameraSpan([{ from: 15, to: 16.5 }], [14, 23]), null);
  assert.deepEqual(cameraSpan([...segments, { from: 34.5, to: 38.7 }], [14, 23]), [14, 39]);
});

test('catalogFor: the labels\' Poses from production\'s records, the built-in ones without any', () => {
  const record = (id, name) => ({ slug: id, name, data: { ...poseToJSON(POSES[0]), id, name } });
  const records = [record('back-neutral', 'Z produkcji'), record('moja-poza', 'Moja'), { slug: 'zepsuta', data: {} }];
  const segments = [{ from: 0, to: 3, label: 'moja-poza' }, { from: 3, to: 5, label: 'back-neutral' }, { from: 5, to: 8, label: 'moja-poza' }];
  assert.deepEqual(catalogFor(segments, records).map((p) => [p.id, p.name]), [['moja-poza', 'Moja'], ['back-neutral', 'Z produkcji']]);
  assert.throws(() => catalogFor([{ label: 'zepsuta' }], records), /Nie ma Pozycji „zepsuta”/);
  // No copy of production's catalog on disk, or nothing usable in it: what the page shows then.
  for (const none of [null, [], [{ slug: 'zepsuta', data: {} }]]) {
    assert.deepEqual(catalogFor([{ label: POSES[0].id }], none), [poseToJSON(POSES[0])]);
  }
  assert.throws(() => catalogFor([{ label: 'moja-poza' }], null), /Nie ma Pozycji/);
});

test('draftSettings: the clicked flyer, the frame step and the upload, or a refusal', () => {
  assert.deepEqual(draftSettings({ segments: [] }), { focus: null, every: null, upload: null });
  assert.deepEqual(
    draftSettings({ focus: { t: 7.5, x: 320, y: 180, extra: 1 }, every: 3, upload: { as: 'track', name: 'Lot', key: 'x' } }),
    { focus: { t: 7.5, x: 320, y: 180 }, every: 3, upload: { as: 'track', name: 'Lot' } }
  );
  for (const focus of [{ t: 7 }, { t: '7', x: 1, y: 1 }, 'flyer', [1, 2, 3]]) assert.throws(() => draftSettings({ focus }), /flyera/);
  for (const every of [0, 1.5, '3']) assert.throws(() => draftSettings({ every }), /Krok klatek/);
  for (const upload of [{ as: 'pose', name: 'x' }, { as: 'track' }, 'track']) assert.throws(() => draftSettings({ upload }), /wgrać/);
});

test('status: the settings of the last draft request come back, so a page opened again restores them', () => {
  const settings = { segments: [{ from: 7, to: 17, label: 'back-neutral' }], focus: { t: 7.3, x: 640, y: 360 }, every: 3 };
  const got = status({ id: 'abc', dir: '/tmp/abc', file: 'lot.mp4', name: 'lot', state: 'body3d', draft: { kind: 'quick', n: 1 }, ...settings });
  assert.deepEqual({ segments: got.segments, focus: got.focus, every: got.every }, settings);
  assert.deepEqual(got.draft, { kind: 'quick', n: 1 });
  // A film that was never drafted has none of them.
  assert.equal(status({ id: 'abc', dir: '/tmp/abc', state: 'download' }).segments, undefined);
});

test('surety: per frame the least sure arm or leg joint, steadied over the neighbours', () => {
  const frame = (t, bark, kolano) => ({ t, confidence: { shoulder_left: bark, knee_right: kolano, spine: 0.01 } });
  const got = surety([frame(0, 0.6, 0.9), frame(0.1, 0, 0.9), frame(0.2, 0.7, 0.9), frame(1, 0.9, 0.3)]);
  assert.deepEqual(got.map((f) => f.joint), ['shoulder_left', 'shoulder_left', 'shoulder_left', 'knee_right']);
  assert.equal(got[1].sure, 0.6, 'one flickering frame does not sink the joint');
  assert.equal(got[3].sure, 0.3);
  // Two overlapping segments, and an elbow the first frame does not see.
  const late = { t: 5, confidence: { elbow_left: 0.05, knee_right: 0.9 } };
  assert.deepEqual(surety([frame(4, 0.6, 0.9), late, frame(4, 0.6, 0.9)]).map((f) => f.t), [4, 5]);
  assert.equal(surety([frame(0, 0.6, 0.9), late])[1].joint, 'shoulder_left', 'a limb out of sight is not a sure one');
  assert.equal(surety([{ t: 0, confidence: { knee_right: 0.9 } }, late])[1].joint, 'elbow_left');
});

test('health: reports what is installed and whether a key is set, never the key', () => {
  const got = health({ token: 's3cret-token', api: 'https://app.example', samReady: true });
  assert.deepEqual(got, { sam: true, key: true, api: 'https://app.example' });
  assert.ok(!JSON.stringify(got).includes('s3cret'));
  assert.deepEqual(health({ samReady: false }), { sam: false, key: false, api: null });
  // The new address follows the same refusal rules as the others.
  assert.match(refusal({ method: 'GET', remote: '192.168.0.17', host: 'localhost:5190' }), /komputera/);
});

test('startPlan: venv only when missing, then vite on its own config', () => {
  const [venv, pip, vite] = startPlan({ hasVenv: false });
  assert.deepEqual([venv.args.join(' '), pip.args.join(' ')], ['-m venv venv', '-r requirements.txt'].map((x, i) => (i ? `install ${x}` : x)));
  assert.equal(vite.args.join(' '), '--config vite.wideo.config.js --open /wideo.html');
  const plan = startPlan({ hasVenv: true });
  assert.equal(plan.length, 1);
  assert.ok(!plan.some((step) => /body3d-setup/.test(JSON.stringify(step))));
});
