/**
 * Dane testowe przez API — sesja z `logIn`, CSRF z ciasteczka, tak jak front
 * (`src/data/repo.js`). Tory we współrzędnych komory; pierwszy waypoint ze
 * stemplem pozycji z katalogu — bez niego serwer odrzuca Tor (FK, README).
 */
const POSE = 'belly-neutral';

export async function api(page, method, path, data) {
  const csrf = (await page.context().cookies()).find((c) => c.name === 'csrftoken')?.value ?? '';
  const res = await page.request.fetch(`/api${path}`, {
    method,
    data,
    headers: { 'X-CSRFToken': csrf, 'Content-Type': 'application/json' },
  });
  if (!res.ok()) throw new Error(`${method} /api${path}: ${res.status()} ${await res.text()}`);
  return res.status() === 204 ? null : res.json();
}

/** Tor z punktów `[x, y, z]`, co `step` s. Zwraca slug. */
export async function makeTrack(page, label, points, step = 1) {
  const data = {
    id: 'nowy',
    label,
    closed: false,
    facing: 'fixed',
    waypoints: points.map(([x, y, z], i) => ({ t: i * step, at: { x, y, z }, ...(i === 0 ? { poseId: POSE } : {}) })),
  };
  return (await api(page, 'POST', '/clips/', { label, data })).slug;
}

/** Figura na zapisanych Torach (przesunięcie 0), `dts` — opóźnienia flyerów, `disciplines` — slugi działów. Zwraca slug. */
export async function makeFigure(page, label, clipIds, { group = 'free', code = '', dts = [], disciplines = [] } = {}) {
  const data = {
    id: 'nowa',
    count: clipIds.length,
    group,
    ...(code ? { code } : {}),
    flyers: clipIds.map((clipId, i) => ({ clipId, offset: { x: 0, z: 0 }, dt: dts[i] ?? 0 })),
  };
  return (await api(page, 'POST', '/formations/', { label, data, disciplines })).slug;
}

/** Sprzątanie: błąd (rekord już usunięty) nie wywraca testu. */
export const drop = (page, kind, slug) => api(page, 'DELETE', `/${kind}/${slug}/`).catch(() => null);

/**
 * Sprząta rekordy po testach, które padły przed własnym `drop` (przekroczony czas pomija `finally`): inaczej
 * następny test widzi cudze Tory. Testowe poznaje po stemplu czasu w nazwie.
 */
export async function dropLeftovers(page) {
  for (const kind of ['sequences', 'formations', 'clips']) {
    const list = await api(page, 'GET', `/${kind}/`);
    for (const r of list.results ?? list) if (/ \d{13}\b/.test(r.label)) await drop(page, kind, r.slug);
  }
}
