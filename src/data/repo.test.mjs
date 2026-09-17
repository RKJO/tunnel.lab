/**
 * Testy warstwy dostępu do danych na podstawionym `fetch`.
 *
 * Bez sieci i bez przeglądarki: sprawdzamy kontrakt, nie serwer. Serwer ma
 * własne testy w `server/library/tests/`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { cookie: 'csrftoken=TOKEN123' };

const calls = [];
const stub = (handler) => {
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return handler(url, options);
  };
};
const ok = (body) => ({ ok: true, status: 200, json: async () => body });

const POSE_DATA = {
  id: 'sit-fly',
  name: 'Sit fly',
  category: 'sit',
  body: { pitch: 0, roll: 0, yaw: 0 },
  joints: {},
  cues: [],
};

const CLIP_DATA = {
  id: 'carving',
  label: 'Carving',
  closed: false,
  facing: 'tangent',
  aimAt: 'axis',
  waypoints: [{ t: 0, at: { x: 0, y: 1.2, z: 0 } }],
};

test('listPoses rozpakowuje pole data z rekordów', async () => {
  calls.length = 0;
  stub(async () => ok([{ slug: 'sit-fly', data: POSE_DATA }]));
  const { listPoses } = await import('./repo.js?1');
  const poses = await listPoses();
  assert.equal(poses.length, 1);
  assert.equal(poses[0].id, 'sit-fly');
  assert.equal(calls[0].url, '/api/poses/');
});

test('savePose wysyła name, nie id — slug nadaje serwer', async () => {
  calls.length = 0;
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 'sit-fly-2', data: { ...POSE_DATA, id: 'sit-fly-2' } }) }
      : ok([]),
  );
  const { savePose } = await import('./repo.js?2');
  const { id } = await savePose({ name: 'Sit fly', category: 'sit', pose: POSE_DATA });
  assert.equal(id, 'sit-fly-2');
  const post = calls.find((c) => c.options.method === 'POST');
  const body = JSON.parse(post.options.body);
  assert.equal(body.name, 'Sit fly');
  assert.equal(post.options.headers['X-CSRFToken'], 'TOKEN123');
});

test('błąd serwera leci jako ApiError ze statusem', async () => {
  stub(async () => ({
    ok: false,
    status: 400,
    json: async () => ({ data: ['joints: zmyślony staw'] }),
  }));
  const { savePose, ApiError } = await import('./repo.js?3');
  await assert.rejects(
    () => savePose({ name: 'Zła', category: 'sit', pose: POSE_DATA }),
    (err) => err instanceof ApiError && err.status === 400,
  );
});

test('removePose przy 409 niesie listę torów', async () => {
  stub(async () => ({
    ok: false,
    status: 409,
    json: async () => ({ detail: 'Pozycja jest używana w torach.', clips: ['carving'] }),
  }));
  const { removePose, ApiError } = await import('./repo.js?4');
  await assert.rejects(
    () => removePose('sit-fly'),
    (err) => err instanceof ApiError && err.status === 409 && err.body.clips[0] === 'carving',
  );
});

test('nieudany zapis odkłada kopię awaryjną', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  stub(async () => {
    throw new TypeError('Failed to fetch');
  });
  const { savePose, pendingPose } = await import('./repo.js?5');
  await assert.rejects(() => savePose({ name: 'Sit fly', category: 'sit', pose: POSE_DATA }));
  assert.equal(pendingPose().name, 'Sit fly');
});

test('udany zapis czyści kopię awaryjną', async () => {
  const store = new Map([['tunnel-lab.pending.v1', JSON.stringify({ name: 'stara' })]]);
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 'sit-fly', data: POSE_DATA }) }
      : ok([]),
  );
  const { savePose, pendingPose } = await import('./repo.js?6');
  await savePose({ name: 'Sit fly', category: 'sit', pose: POSE_DATA });
  assert.equal(pendingPose(), null);
});

test('nieudany zapis toru odkłada kopię pod OSOBNYM kluczem niż pozycja', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  stub(async () => {
    throw new TypeError('Failed to fetch');
  });
  const { saveTrack, pendingClip, pendingPose } = await import('./repo.js?8b');
  await assert.rejects(() => saveTrack({ name: 'Carving', clip: CLIP_DATA }));
  assert.equal(pendingClip().label, 'Carving');
  // Kopia toru nie ma prawa nadpisać ani udawać kopii pozycji.
  assert.equal(pendingPose(), null);
});

test('nieudany zapis i ponowienie po sukcesie gasi kopię awaryjną', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  let callCount = 0;
  stub(async (url, options) => {
    if (options.method === 'POST') {
      callCount++;
      if (callCount === 1) throw new TypeError('Network error');
      return { ok: true, status: 201, json: async () => ({ slug: 'sit-fly', data: POSE_DATA }) };
    }
    return ok([]);
  });
  const { savePose, pendingPose, retryPendingPose } = await import('./repo.js?7');

  // Pierwszy zapis zawodzi
  await assert.rejects(() => savePose({ name: 'Sit fly', category: 'sit', pose: POSE_DATA }));
  assert.equal(pendingPose().name, 'Sit fly');

  // Ponowienie succeeds
  const result = await retryPendingPose();
  assert(result.id);
  assert(result.poses.length > 0);

  // Kopia powinna być czysta
  assert.equal(pendingPose(), null);
});

test('ponowienie zawiodło zostawia kopię — user może spróbować jeszcze raz', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  stub(async (url, options) => {
    if (options.method === 'POST') {
      throw new TypeError('Network still broken');
    }
    return ok([]);
  });
  const { savePose, pendingPose, retryPendingPose } = await import('./repo.js?8');

  // Początkowy zapis zawodzi
  await assert.rejects(() => savePose({ name: 'Sit fly', category: 'sit', pose: POSE_DATA }));
  const backup = pendingPose();
  assert.equal(backup.name, 'Sit fly');
  assert(backup.data);

  // Ponowienie też zawodzi
  await assert.rejects(() => retryPendingPose());

  // Kopia powinna przetrwać — musi zostać dla następnej próby
  const stillThere = pendingPose();
  assert(stillThere);
  assert.equal(stillThere.name, 'Sit fly');
  assert.deepEqual(stillThere.data, backup.data);
});

/*
 * Zapisany tor oglądają inni, więc pozycja musi w nim SIEDZIEĆ. Żywy edytor
 * dopuszcza gołą pierwszy waypoint (sylwetkę bierze wtedy z panelu) — zapis jest
 * jedynym miejscem, gdzie ta pozycja wchodzi do danych, i wchodzi raz.
 */
const memoryStorage = () => {
  const store = new Map();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
};

test('zapis toru stempluje pierwszy waypoint pozycją z panelu', async () => {
  calls.length = 0;
  globalThis.localStorage = memoryStorage();
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 'tor', data: CLIP_DATA }) }
      : ok([]),
  );
  const { saveTrack } = await import('./repo.js?stamp1');
  await saveTrack({ name: 'Tor', clip: CLIP_DATA, poseId: 'back-neutral' });
  const post = calls.find((c) => c.options.method === 'POST');
  assert.equal(JSON.parse(post.options.body).data.waypoints[0].poseId, 'back-neutral');
});

// Kontrola negatywna: stempel wchodzi tylko w pustkę, nie podmienia wyboru autora.
test('stempel nie rusza pierwszego waypointu, który ma własną pozycję', async () => {
  calls.length = 0;
  globalThis.localStorage = memoryStorage();
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 'tor', data: CLIP_DATA }) }
      : ok([]),
  );
  const { saveTrack } = await import('./repo.js?stamp2');
  const clip = { ...CLIP_DATA, waypoints: [{ ...CLIP_DATA.waypoints[0], poseId: 'sit-neutral' }] };
  await saveTrack({ name: 'Tor', clip, poseId: 'back-neutral' });
  const post = calls.find((c) => c.options.method === 'POST');
  assert.equal(JSON.parse(post.options.body).data.waypoints[0].poseId, 'sit-neutral');
});


const memory = () => {
  const store = new Map();
  return { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
};

test('ponowienie zapisu toru po sukcesie gasi kopie awaryjna', async () => {
  globalThis.localStorage = memory();
  let posts = 0;
  stub(async (url, options) => {
    if (options.method === 'POST') {
      posts += 1;
      if (posts === 1) throw new TypeError('Network error');
      return { ok: true, status: 201, json: async () => ({ slug: 'carving', data: CLIP_DATA }) };
    }
    return ok([]);
  });
  const { saveTrack, pendingClip, retryPendingClip } = await import('./repo.js?clip-retry-ok');
  await assert.rejects(() => saveTrack({ name: 'Carving', clip: CLIP_DATA }));
  assert.equal(pendingClip().label, 'Carving');
  const result = await retryPendingClip();
  assert.equal(result.id, 'carving');
  assert.equal(pendingClip(), null);
});

// Kontrola negatywna: ponowienie, ktore tez zawodzi, NIE gasi kopii.
test('nieudane ponowienie zapisu toru zostawia kopie', async () => {
  globalThis.localStorage = memory();
  stub(async (url, options) => {
    if (options.method === 'POST') throw new TypeError('Network still broken');
    return ok([]);
  });
  const { saveTrack, pendingClip, retryPendingClip } = await import('./repo.js?clip-retry-fail');
  await assert.rejects(() => saveTrack({ name: 'Carving', clip: CLIP_DATA }));
  await assert.rejects(() => retryPendingClip());
  assert.equal(pendingClip().label, 'Carving');
});

test('usuniety tor znika z listy, reszta zostaje', async () => {
  globalThis.localStorage = memory();
  stub(async (url, options) =>
    options.method === 'DELETE'
      ? { ok: true, status: 204, json: async () => null }
      : ok([
          { slug: 'carving', data: CLIP_DATA },
          { slug: 'drugi', data: { ...CLIP_DATA, id: 'drugi', label: 'Drugi' } },
        ])
  );
  const { removeTrack } = await import('./repo.js?remove-track');
  const left = await removeTrack('carving');
  assert.deepEqual(left.map((c) => c.id), ['drugi']);
});
