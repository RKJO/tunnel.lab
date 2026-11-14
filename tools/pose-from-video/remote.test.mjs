import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRemote, RemoteError } from './remote.mjs';
import { posesAnswer } from './studio.mjs';

async function serve(handler) {
  const seen = [];
  const server = createServer((req, res) => {
    seen.push(req);
    handler(req, res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { seen, api: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
}
const json = (res, code, body) => res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));

test('sends the token and builds the URL under /api', async () => {
  const s = await serve((req, res) => json(res, 200, [{ slug: 'a' }]));
  const remote = createRemote({ api: `${s.api}/`, token: 'sekret' });
  assert.deepEqual(await remote.get('/poses/'), [{ slug: 'a' }]);
  assert.equal(s.seen[0].url, '/api/poses/');
  assert.equal(s.seen[0].headers.authorization, 'Token sekret');
  await s.close();
});

test('an address outside the API is refused before any request', async () => {
  const s = await serve((req, res) => json(res, 200, {}));
  const remote = createRemote({ api: s.api, token: 't' });
  await assert.rejects(remote.get('//evil.example/x'));
  await assert.rejects(remote.get('https://evil/x'));
  await assert.rejects(remote.get('poses'));
  assert.equal(s.seen.length, 0);
  await s.close();
});

test('403 becomes RemoteError with status and detail', async () => {
  const s = await serve((req, res) => json(res, 403, { detail: 'Klucz nie ma uprawnień.' }));
  const err = await createRemote({ api: s.api, token: 't' }).get('/poses/').catch((e) => e);
  assert.ok(err instanceof RemoteError);
  assert.equal(err.status, 403);
  assert.equal(err.detail, 'Klucz nie ma uprawnień.');
  await s.close();
});

test('a non-local http API is refused when the remote is created', () => {
  assert.throws(() => createRemote({ api: 'http://example.com', token: 't' }), /https/);
  assert.ok(createRemote({ api: 'https://example.com', token: 't' }).configured);
  assert.equal(createRemote({}).configured, false);
});

test('poses: success writes the cache, a dead server returns it flagged stale', async () => {
  const cache = join(mkdtempSync(join(tmpdir(), 'poses-')), 'sub', 'poses.json');
  const s = await serve((req, res) => json(res, 200, [{ slug: 'a' }]));
  const remote = createRemote({ api: s.api, token: 't' });
  assert.deepEqual(await posesAnswer(remote, cache), [200, [{ slug: 'a' }], {}]);
  assert.ok(existsSync(cache));
  await s.close();
  assert.deepEqual(await posesAnswer(remote, cache), [200, [{ slug: 'a' }], { 'X-Wideo-Stale': '1' }]);
});

test('poses: a 200 that is not a list (captive portal) keeps the offline copy, or is 502', async () => {
  const cache = join(mkdtempSync(join(tmpdir(), 'poses-')), 'poses.json');
  const html = await serve((req, res) => res.writeHead(200, { 'Content-Type': 'text/html' }).end('<html>login</html>'));
  const remote = createRemote({ api: html.api, token: 't' });
  assert.equal((await posesAnswer(remote, cache))[0], 502);
  assert.ok(!existsSync(cache));
  writeFileSync(cache, JSON.stringify([{ slug: 'a' }]));
  assert.deepEqual(await posesAnswer(remote, cache), [200, [{ slug: 'a' }], { 'X-Wideo-Stale': '1' }]);
  assert.deepEqual(JSON.parse(readFileSync(cache, 'utf8')), [{ slug: 'a' }]);
  await html.close();
});

test('poses: no cache and no server is 502; no API and no cache is 400', async () => {
  const cache = join(mkdtempSync(join(tmpdir(), 'poses-')), 'poses.json');
  const s = await serve((req, res) => json(res, 200, []));
  const remote = createRemote({ api: s.api, token: 't' });
  await s.close();
  assert.equal((await posesAnswer(remote, cache))[0], 502);
  const [code, body] = await posesAnswer(createRemote({}), cache);
  assert.equal(code, 400);
  assert.match(body.error, /WIDEO_API_URL/);
});
