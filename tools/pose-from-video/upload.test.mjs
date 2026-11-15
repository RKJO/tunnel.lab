import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRemote } from './remote.mjs';
import { freeName, uploadDraft, ADMIN_KEY } from './upload.mjs';

const at = { x: 0, y: 1.6, z: 0 };
const clip = {
  id: 'tor-wideo',
  waypoints: [
    { t: 0, at, poseId: 'back-neutral' },
    { t: 1, at, poseId: 'back-up' },
    { t: 2, at, poseId: 'back-up' },
  ],
};

/** A fake production: answers GETs from `lists`, records every other request; `fail` answers one POST with an error. */
async function production({ role = 'instructor', lists = {}, fail } = {}) {
  const calls = [];
  const server = createServer(async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    const path = req.url.replace(/^\/api/, '');
    calls.push({ method: req.method, path, auth: req.headers.authorization, body: text && JSON.parse(text) });
    const send = (code, body) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    if (req.method === 'GET') return send(200, path === '/me/' ? { authenticated: true, role } : (lists[path] ?? []));
    if (fail && calls.filter((c) => c.method === 'POST').length === fail.at) return send(fail.status, { detail: fail.detail });
    const { label } = JSON.parse(text);
    send(201, { slug: `${label}-slug`, label });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const remote = createRemote({ api: `http://127.0.0.1:${server.address().port}`, token: 'sekret' });
  return { calls, remote, posts: () => calls.filter((c) => c.method !== 'GET'), close: () => server.close() };
}

test('uploadError: production down, a refusal of the server, a fault of the tool each in their own words', async () => {
  const { uploadError } = await import('./upload.mjs');
  const { RemoteError } = await import('./remote.mjs');
  assert.match(uploadError(new TypeError('fetch failed')), /nie odpowiada/);
  assert.match(uploadError(Object.assign(new Error('x'), { name: 'TimeoutError' })), /nie odpowiada/);
  assert.match(uploadError(new RemoteError(400, 'Zły Tor.')), /odrzuciła zapis \(400\): Zły Tor\./);
  assert.equal(uploadError(new TypeError('clip.waypoints is undefined')), 'Wgrywanie się nie udało (clip.waypoints is undefined).');
});

test('freeName: the name, or the first "· k" none of the records uses', () => {
  assert.equal(freeName('Lot', []), 'Lot');
  assert.equal(freeName('Lot', ['Lot']), 'Lot · 2');
  assert.equal(freeName('Lot', ['Lot · 1. back-up', 'Lot · 2']), 'Lot · 3');
  assert.equal(freeName('Lot', ['Lotka']), 'Lot');
});

test('a track goes up as one POST with the token header', async () => {
  const p = await production();
  const { saved } = await uploadDraft({ as: 'track', name: 'Lot', film: 'f' }, clip, { remote: p.remote });
  assert.deepEqual(p.posts().map((c) => [c.method, c.path, c.body.label]), [['POST', '/clips/', 'Lot']]);
  assert.equal(p.posts()[0].auth, 'Token sekret');
  assert.equal(p.posts()[0].body.published, undefined);
  assert.deepEqual(saved, [{ kind: 'track', slug: 'Lot-slug', label: 'Lot' }]);
  p.close();
});

test('a sequence posts tracks, figures, then the sequence, in film order, the film in meta', async () => {
  const p = await production();
  await uploadDraft({ as: 'sequence', name: 'Lot', film: 'reel' }, clip, { remote: p.remote, poseName: (id) => id });
  assert.deepEqual(p.posts().map((c) => c.path), ['/clips/', '/formations/', '/clips/', '/formations/', '/sequences/']);
  const [, figure, , , sequence] = p.posts().map((c) => c.body);
  assert.equal(figure.data.flyers[0].clipId, 'Lot · 1. back-neutral-slug');
  assert.deepEqual(figure.data.meta, { film: 'reel' });
  assert.deepEqual(sequence.data.meta, { film: 'reel' });
  p.close();
});

test('an admin or editor key is refused before anything is posted', async () => {
  for (const role of ['admin', 'editor']) {
    const p = await production({ role });
    await assert.rejects(uploadDraft({ as: 'track', name: 'Lot' }, clip, { remote: p.remote }), { message: ADMIN_KEY });
    assert.equal(p.posts().length, 0);
    p.close();
  }
});

test('a 400 from the server comes with its detail and what went up before it', async () => {
  const p = await production({ fail: { at: 2, status: 400, detail: 'Nie ma Pozycji „x”.' } });
  const err = await uploadDraft({ as: 'figure', name: 'Lot' }, clip, { remote: p.remote }).catch((e) => e);
  assert.equal(err.status, 400);
  assert.deepEqual(err.saved, [{ kind: 'track', slug: 'Lot-slug', label: 'Lot' }]);
  assert.equal(p.posts().length, 2, 'not retried by itself');
  p.close();
});

test('a name the account already has goes up as "… · 2", with no PUT or DELETE', async () => {
  const p = await production({ lists: { '/clips/': [{ label: 'Lot', mine: true }, { label: 'Lot · 2', mine: false }] } });
  await uploadDraft({ as: 'track', name: 'Lot' }, clip, { remote: p.remote });
  assert.deepEqual(p.posts().map((c) => [c.method, c.body.label]), [['POST', 'Lot · 2']]);
  p.close();
});
