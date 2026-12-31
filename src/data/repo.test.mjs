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
  const { id } = await savePose({ name: 'Sit fly', pose: POSE_DATA });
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
    () => savePose({ name: 'Zła', pose: POSE_DATA }),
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
  await assert.rejects(() => savePose({ name: 'Sit fly', pose: POSE_DATA }));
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
  await savePose({ name: 'Sit fly', pose: POSE_DATA });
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
  await assert.rejects(() => savePose({ name: 'Sit fly', pose: POSE_DATA }));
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
  await assert.rejects(() => savePose({ name: 'Sit fly', pose: POSE_DATA }));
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

test('saveFormation wysyła group, code, dt i disciplines (pusta lista, gdy brak); lista niesie mine i dyscypliny z serwera', async () => {
  calls.length = 0;
  const data = { id: 's1', count: 1, group: 'snake', code: 'S-1',
    flyers: [{ clipId: 'carving', offset: { x: 0, z: 0 }, dt: 0.5 }] };
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 's1', mine: true, disciplines: ['dynamic'], data }) }
      : ok([{ slug: 'x', mine: false, disciplines: [], data: { ...data, id: 'x' } }]));
  const { saveFormation } = await import('./repo.js?53');
  const { formations } = await saveFormation({
    name: 'S1', count: 1, flyers: data.flyers, group: 'snake', code: 'S-1', disciplines: ['dynamic'] });
  const body = JSON.parse(calls.find((c) => c.options.method === 'POST').options.body);
  assert.equal(body.data.group, 'snake');
  assert.equal(body.data.code, 'S-1');
  assert.equal(body.data.flyers[0].dt, 0.5);
  assert.deepEqual(body.disciplines, ['dynamic']);
  assert.deepEqual(formations.map((f) => [f.id, f.mine]), [['x', false], ['s1', true]]);
  assert.deepEqual(formations[1].disciplines, ['dynamic']);
  // Nowa Figura bez wybranych działów: pusta lista, nie brak klucza.
  calls.length = 0;
  await saveFormation({ name: 'S1', count: 1, flyers: data.flyers });
  assert.deepEqual(JSON.parse(calls.find((c) => c.options.method === 'POST').options.body).disciplines, []);
});

test('saveSequence wysyła label, kroki i dyscypliny', async () => {
  calls.length = 0;
  const saved = { slug: 'speed', mine: true, disciplines: ['dynamic'],
    data: { id: 'speed', label: 'Speed', count: 2, steps: [{ figure: 'duo', mirror: true }] } };
  stub(async (url, options) =>
    options.method === 'POST' ? { ok: true, status: 201, json: async () => saved } : ok([]));
  const { saveSequence } = await import('./repo.js?54');
  const { id, sequences } = await saveSequence({
    name: 'Speed', count: 2, steps: [{ figure: 'duo', mirror: true }], disciplines: ['dynamic'] });
  assert.equal(id, 'speed');
  assert.equal(sequences[0].mine, true);
  const body = JSON.parse(calls.find((c) => c.options.method === 'POST').options.body);
  assert.equal(body.label, 'Speed');
  assert.deepEqual(body.disciplines, ['dynamic']);
  assert.deepEqual(body.data.steps, [{ figure: 'duo', mirror: true }]);
});

test('zapis tej samej Figury i Sekwencji zachowuje meta wczytanego rekordu, inna nazwa go nie dostaje', async () => {
  const meta = { source: { video: 'lot.mp4', t: [1, 4] } };
  const figure = { id: 'duo', count: 1, flyers: [{ clipId: 'carving', offset: { x: 0, z: 0 }, dt: 0 }], meta };
  const seq = { id: 'speed', count: 1, steps: [{ figure: 'duo' }], meta };
  stub(async (url, options) => {
    if (options.method === 'POST') return { ok: true, status: 201, json: async () => ({ slug: 'x', data: JSON.parse(options.body).data }) };
    return ok(url.includes('sequences') ? [{ slug: 'speed', mine: true, data: seq }] : [{ slug: 'duo', mine: true, data: figure }]);
  });
  const { listFormations, listSequences, saveFormation, saveSequence } = await import('./repo.js?meta');
  await listFormations();
  await listSequences();
  const posted = () => JSON.parse(calls.filter((c) => c.options.method === 'POST').at(-1).options.body).data;
  await saveFormation({ name: 'Duo', count: 1, flyers: figure.flyers });
  assert.deepEqual(posted().meta, meta);
  await saveFormation({ name: 'Trio', count: 1, flyers: figure.flyers });
  assert.equal('meta' in posted(), false);
  await saveSequence({ name: 'Speed', count: 1, steps: seq.steps });
  assert.deepEqual(posted().meta, meta);
  await saveSequence({ name: 'Inna', count: 1, steps: seq.steps });
  assert.equal('meta' in posted(), false);
});

test('copyRecord woła /copy/ i unieważnia cache listy', async () => {
  calls.length = 0;
  let listed = 0;
  stub(async (url, options) => {
    if (options.method === 'POST') return { ok: true, status: 201, json: async () => ({ slug: 'duo-2' }) };
    listed += 1;
    return ok([]);
  });
  const { copyRecord, listFormations } = await import('./repo.js?55');
  await listFormations();
  assert.equal(await copyRecord('formations', 'duo'), 'duo-2');
  await listFormations();
  assert.equal(listed, 2);
  assert.ok(calls.some((c) => c.url === '/api/formations/duo/copy/'));
});

test('ocena rekordu wczytuje od nowa także Tory: zatwierdzona Figura przynosi własne', async () => {
  const listed = [];
  stub(async (url, options) => {
    if (options.method === 'POST') return ok({ slug: 'duo-moje' });
    listed.push(url);
    return ok([]);
  });
  const { reviewRecord, listFormations, listClips } = await import('./repo.js?review');
  await listClips();
  await listFormations();
  assert.equal(await reviewRecord('formations', 'duo', 'approved'), 'duo-moje');
  await listClips();
  await listFormations();
  assert.deepEqual(listed, ['/api/clips/', '/api/formations/', '/api/clips/', '/api/formations/']);
});

test('listPoses niesie kategorię z rekordu, stary serwer daje null (KT6)', async () => {
  stub(async () =>
    ok([
      { slug: 'sit-fly', kind: 'head-up', mine: true, data: POSE_DATA },
      { slug: 'stara', data: { ...POSE_DATA, id: 'stara' } },
    ])
  );
  const { listPoses } = await import('./repo.js?kind1');
  const poses = await listPoses();
  assert.equal(poses.find((p) => p.id === 'sit-fly').kind, 'head-up');
  assert.equal(poses.find((p) => p.id === 'stara').kind, null);
});

test('savePose wysyła kind tylko, gdy jest (KT8)', async () => {
  calls.length = 0;
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 'sit-fly', kind: 'head-up', data: POSE_DATA }) }
      : ok([])
  );
  const { savePose } = await import('./repo.js?kind2');
  const { poses } = await savePose({ name: 'Sit fly', kind: 'head-up', pose: POSE_DATA });
  assert.equal(poses.find((p) => p.id === 'sit-fly').kind, 'head-up');
  await savePose({ name: 'Sit fly', pose: POSE_DATA });
  const [a, b] = calls.filter((c) => c.options.method === 'POST').map((c) => JSON.parse(c.options.body));
  assert.equal(a.kind, 'head-up');
  // Kontrola negatywna: bez kategorii pole nie idzie — serwer zostawia `kind` rekordu.
  assert.equal('kind' in b, false);
});

test('savePose wysyła orientację kategorii w data i starą category jako lustro (Task 12)', async () => {
  calls.length = 0;
  stub(async (url, options) =>
    options.method === 'POST'
      ? { ok: true, status: 201, json: async () => ({ slug: 'side-fly', kind: 'sideways', data: { ...POSE_DATA, id: 'side-fly' } }) }
      : ok([])
  );
  const { savePose } = await import('./repo.js?orient');
  await savePose({ name: 'Side fly', kind: 'sideways', orientation: 'side', pose: POSE_DATA });
  await savePose({ name: 'Sit fly', pose: POSE_DATA });
  const [a, b] = calls.filter((c) => c.options.method === 'POST').map((c) => JSON.parse(c.options.body));
  assert.deepEqual([a.data.orientation, a.data.category, a.category, a.kind], ['side', 'belly', 'belly', 'sideways']);
  // Bez `orientation` — orientacja pozy (`POSE_DATA` ma starą `category: 'sit'`).
  assert.deepEqual([b.data.orientation, b.category], ['head-up', 'sit']);
});

test('listPoseKinds czyta /pose-kinds/', async () => {
  calls.length = 0;
  stub(async () => ok([{ slug: 'belly', name: 'Belly', orientation: 'belly', order: 1 }]));
  const { listPoseKinds } = await import('./repo.js?kind3');
  assert.equal((await listPoseKinds())[0].slug, 'belly');
  assert.ok(calls[0].url.endsWith('/api/pose-kinds/'));
});

test('zła Sekwencja z serwera wypada z listy, reszta zostaje', async () => {
  stub(async () => ok([
    { slug: 'ok', data: { id: 'ok', count: 1, steps: [{ figure: 'a' }] } },
    { slug: 'zla', data: { id: 'zla', count: 1, steps: [{ figure: 'a', local: { 0: {} } }] } },
  ]));
  const { listSequences } = await import('./repo.js?56');
  const errors = [];
  const orig = console.error;
  console.error = (...a) => errors.push(a);
  try {
    assert.deepEqual((await listSequences()).map((q) => q.id), ['ok']);
  } finally {
    console.error = orig;
  }
  assert.equal(errors.length, 1);
});

test('listPools czyta /api/pools/ bez przeróbek; Figury z listy niosą `published` (etap B, D9)', async () => {
  const pool = {
    slug: 'd2w-d4w', name: 'D2W & D4W', order: 1, counts: [2, 4],
    groups: { snake: ['S-1'], vertical: ['V-1'], mixer: ['M-1'] },
  };
  const data = { id: 'x', count: 1, flyers: [{ clipId: 'c', offset: { x: 0, z: 0 } }] };
  stub(async (url) =>
    url.endsWith('/pools/')
      ? ok([pool])
      : ok([
          { slug: 'x', mine: false, published: true, disciplines: [], data },
          // Brak pola (stary backend w oknie wdrożenia) = nieopublikowana.
          { slug: 'y', mine: false, disciplines: [], data: { ...data, id: 'y' } },
        ]));
  const { listPools, listFormations } = await import('./repo.js?57');
  assert.deepEqual(await listPools(), [pool]);
  const formations = await listFormations();
  assert.deepEqual(formations.map((f) => [f.id, f.published]), [['x', true], ['y', false]]);
});

test('playerSettings czyta ustawienia publicznego playera', async () => {
  calls.length = 0;
  stub(async () => ok({ wind: 35 }));
  const { playerSettings } = await import('./repo.js?settings1');
  assert.deepEqual(await playerSettings(), { wind: 35 });
  assert.equal(calls[0].url, '/api/player-settings/');
});

test('poseFromRecord: a good record becomes a custom Pose, a broken one null', async () => {
  const { poseFromRecord } = await import('./repo.js?pfr');
  const quiet = console.error;
  console.error = () => {};
  try {
    assert.equal(poseFromRecord({ slug: 'sit-fly', data: POSE_DATA }).custom, true);
    assert.equal(poseFromRecord({ slug: 'zly', data: {} }), null);
  } finally {
    console.error = quiet;
  }
});
