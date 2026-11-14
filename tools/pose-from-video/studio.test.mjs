import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraSpan, filmAddress, health, inWork, missingSeconds, refusal, segmentsArg } from './studio.mjs';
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
