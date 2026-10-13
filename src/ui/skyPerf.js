/*
 * Nakładka `?skyperf` (narzędzie właściciela na telefonie): jedna linia pomiaru po wejściu w Niebo.
 * Czyta znaczniki `sky:wait` / `sky:ready` (Scenery.jsx) i `sky:frame` (SkyScenery.jsx). Bez parametru
 * w adresie nic tu się nie dzieje.
 */
const WINDOW_MS = 5000;

export const skyPerfOn = () => new URLSearchParams(location.search).has('skyperf');

// Ostatni znacznik o tej nazwie (nie później niż `before`). Dev z StrictMode montuje efekt dwa razy,
// więc `sky:ready` może być przed właściwym `sky:wait` — dlatego liczy się para wokół `sky:ready`.
const last = (name, before = Infinity) =>
  performance
    .getEntriesByName(name)
    .filter((e) => e.startTime <= before)
    .pop();

/**
 * Pomiar: wait→ready, poziom, renderer, MAX_TEXTURE_SIZE, najdłuższa klatka w 5 s po `sky:ready` oraz
 * `webglcontextlost`. `onText` dostaje gotową linię (na starcie i po 5 s albo po utracie kontekstu).
 * Zwraca funkcję sprzątającą; bez znacznika `sky:ready` nic nie robi.
 */
export function watchSkyPerf(getGl, onText) {
  const ready = last('sky:ready');
  if (!ready) return undefined;
  const wait = last('sky:wait', ready.startTime);
  const canvas = getGl()?.domElement;
  let worst = 0;
  let lost = false;
  let done = false;
  let prev = null;
  let raf = 0;

  // `sky:frame` pada dopiero w pierwszej klatce Nieba — czytany przy każdym odświeżeniu linii, nie raz na starcie.
  const render = () => {
    const info = last('sky:frame')?.detail ?? {};
    onText(
      `Niebo ${wait ? Math.round(ready.startTime - wait.startTime) : '?'} ms · poziom ${info.level ?? '?'} · ` +
        `${info.renderer ?? '?'} · MAX_TEXTURE_SIZE ${info.maxTexture ?? '?'} · najdłuższa klatka ` +
        `${Math.round(worst)} ms${done ? ' (5 s)' : ' (liczę…)'} · context lost: ${lost ? 'tak' : 'nie'}`
    );
  };
  const onLost = () => {
    lost = true;
    render();
  };
  const tick = (t) => {
    if (prev !== null) worst = Math.max(worst, t - prev);
    prev = t;
    if (t - ready.startTime >= WINDOW_MS) {
      done = true;
      render();
      return;
    }
    raf = requestAnimationFrame(tick);
  };

  canvas?.addEventListener('webglcontextlost', onLost);
  render();
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    canvas?.removeEventListener('webglcontextlost', onLost);
  };
}
