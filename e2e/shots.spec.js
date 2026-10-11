/*
 * Zrzuty ujęć dla właściciela (sceneria: Task 5 Niebo, Task 6 hala; awatary) — nie test, narzędzie.
 * Bez SHOTS_DIR pomijany, więc w CI nic nie robi. Użycie:
 *   API_URL=http://localhost:8001 SHOTS_DIR=/tmp/zrzuty SHOTS_TAG=hala SHOTS_HALL=wood \
 *     SHOTS_SIZES=1400x900 npx playwright test e2e/shots.spec.js
 * Niebo (2026-10-10): SHOTS_HALL=sky, a SHOTS_ALTS=4000,2500,1200 robi komplet ujęć na każdej wysokości startu
 * (m n.p.m., `tunnel.sky.alt` w sky.js); SHOTS_LEVEL=full wymusza pełną jakość (domyślnie programowy WebGL bierze `soft`).
 * SHOTS_CLOUDS=0 wyłącza chmury (słoneczny dzień). Pomiar klatki: SHOTS_PERF=1 wypisuje medianę ms/klatkę przy odtwarzaniu.
 * Formacja z różnymi modelami (awatary, 2026-10-09):
 *   SHOTS_COUNT=4 SHOTS_AVATARS=tunnel-black,tunnel-red,skydiver,mannequin  (klucze z src/scene/avatars.js)
 */
import { test } from '@playwright/test';
import { openStudio } from './helpers.js';

const OUT = process.env.SHOTS_DIR;
const TAG = process.env.SHOTS_TAG ?? 'shot';
const SIZES = (process.env.SHOTS_SIZES ?? '1400x900,1280x720').split(',').map((s) => s.split('x').map(Number));
const HALL = process.env.SHOTS_HALL ?? 'wood'; // wood | concrete | none | sky; e2e startuje bez hali (playwright.config.js), więc domyślnie produktowe Deski
const ALTS = (process.env.SHOTS_ALTS ?? '').split(',').filter(Boolean); // tylko Niebo; puste = jeden przebieg od 4000 m
const VIEWS = (process.env.SHOTS_VIEWS ?? 'Swobodna,Przód,Bok,Góra').split(','); // np. SHOTS_VIEWS=Bok — seria wysokości jednym ujęciem
const COUNT = Number(process.env.SHOTS_COUNT ?? 1); // liczba flyerów w szyku (1–4)
const AVATARS = process.env.SHOTS_AVATARS; // np. tunnel-black,skydiver — model per flyer, bez UI (localStorage tunnel.avatars)

test('zrzuty ujęć dla właściciela', async ({ page }) => {
  test.skip(!OUT, 'tylko ręcznie, z SHOTS_DIR');
  test.setTimeout(600_000);
  // Błąd Nieba łapie `SkyBoundary` i zostaje samo tło — bez tego zrzut wygląda jak „pusta scena” bez przyczyny.
  page.on('console', (m) => m.type() === 'error' && console.log('[konsola]', m.text().slice(0, 600)));
  page.on('pageerror', (e) => console.log('[błąd strony]', String(e).slice(0, 600)));
  if (AVATARS) {
    await page.addInitScript((list) => localStorage.setItem('tunnel.avatars', JSON.stringify(list)), AVATARS.split(','));
  }
  for (const [width, height] of SIZES) {
    for (const alt of ALTS.length ? ALTS : [null]) {
      await page.setViewportSize({ width, height });
      if (alt) await page.addInitScript((v) => localStorage.setItem('tunnel.sky.alt', v), alt);
      // Chmury wyłączone: zapis scenerii sprzed wejścia w Niebo (reszta pól wraca do domyślnych).
      if (process.env.SHOTS_CLOUDS === '0') await page.addInitScript(() => localStorage.setItem('tunnel.scenery', '{"clouds":false}'));
      if (process.env.SHOTS_LEVEL) await page.addInitScript((v) => localStorage.setItem('tunnel.sky.level', v), process.env.SHOTS_LEVEL);
      await openStudio(page);
      await page.getByRole('tab', { name: 'Tor', exact: true }).click();
      await page.getByRole('button', { name: 'Carving', exact: true }).click();
      await page.getByRole('button', { name: /^Sceneria/ }).click();
      const halls = { wood: 'Deski', concrete: 'Beton', none: 'Bez hali', sky: 'Niebo' };
      await page.getByRole('group', { name: 'Sceneria' }).getByRole('button', { name: halls[HALL], exact: true }).click();
      if (COUNT > 1) {
        const bar = page.locator('.trackbar');
        await bar.getByRole('tab', { name: 'Szyk', exact: true }).click();
        await bar.getByRole('group', { name: 'Liczba flyerów' }).getByRole('button', { name: String(COUNT), exact: true }).click();
      }
      if (process.env.SHOTS_NOSHELL) {
        // Komora bez szyby (Warstwy → Szyba): dyfuzor nad szybą ma zniknąć razem z nią.
        await page.getByRole('button', { name: /Warstwy/ }).click();
        await page.getByRole('button', { name: 'Szyba' }).click();
      }
      // Niebo dociąga teren i tekstury — pierwsze ujęcie czeka, aż tło przestanie być jednolite.
      if (HALL === 'sky') await page.waitForTimeout(Number(process.env.SHOTS_WAIT ?? 6000));
      const tag = alt ? `${TAG}-${alt}m` : TAG;
      for (const view of VIEWS) {
        await page.getByRole('radio', { name: view }).click();
        await page.waitForTimeout(1200);
        await page.locator('.scene-wrap').screenshot({ path: `${OUT}/${tag}-${width}x${height}-${view}.png` });
      }
      if (process.env.SHOTS_PERF) {
        // Mediana odstępu klatek przy odtwarzaniu (pętla R3F rysuje co rAF) — na programowym WebGL to koszt klatki.
        await page.getByRole('button', { name: 'Odtwórz' }).click();
        const ms = await page.evaluate(
          () =>
            new Promise((resolve) => {
              const gaps = [];
              let prev = performance.now();
              const tick = (now) => {
                gaps.push(now - prev);
                prev = now;
                if (gaps.length < 40) requestAnimationFrame(tick);
                else resolve(gaps.slice(5).sort((a, b) => a - b)[17]);
              };
              requestAnimationFrame(tick);
            })
        );
        console.log(`PERF ${tag} ${width}x${height}: ${ms.toFixed(1)} ms/klatkę`);
      }
    }
  }
});
