/**
 * Zrzuty Pozycji z przodu i z boku — do oceny ułożenia ciała na obrazie, nie na liczbach.
 * Narzędzie deweloperskie, nie test. Wymaga działającego stosu (Django + Vite na 5174) i konta e2e.
 *
 *   node scripts/pose-shots.mjs <katalog-wyjściowy> <etykieta> [kandydat.json]
 *
 * `kandydat.json` to fragment rekordu Pozycji (`{ "joints": {…} }`), podmieniany w odpowiedzi
 * `/api/poses/` — kandydata ogląda się BEZ zapisu do bazy. Bez pliku zrzut pokazuje to, co w bazie.
 *
 * Zmienne: POSE (nazwa w bibliotece, domyślnie „Neutral Door"), AVATAR (klucz z avatars.js),
 * ORIGIN (adres studia, domyślnie http://localhost:5174, np. worktree na innych portach),
 * VIEWS (przod,bok,gora,swobodna), AXES=1 (rozwinięta partia „Ciało", czyli osie X/Y/Z),
 * BODY=pitch,yaw,roll (z AXES), ZOOM / PAN / CROP (kadr), FULL=1 (cała strona), SOFT=1 (bez GPU).
 * ORBIT=n: po każdym widoku jeszcze n zrzutów, każdy po obrocie kamery o 1/n pełnego koła (pętla zamknięta analizy
 * wideo: ta sama Pozycja oglądana dookoła, jak flyer w powolnym obrocie).
 *
 * Trzy rzeczy, które kosztowały czas (2026-10-13):
 *  - GPU zamiast swiftshadera z konfiguracji e2e: zrzut w 19 s zamiast 3 minut;
 *  - kurs waypointu na zero, bo flyer przy drzwiach stoi skosem — dopiero wtedy presety „Przód"
 *    i „Bok" patrzą dokładnie z przodu i z boku;
 *  - warstwy „Szyba" i „Tor" wyłączone: słup ramy i kropka waypointu zasłaniają sylwetkę.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { openStudio } from '../e2e/helpers.js';

const [out, tag, file] = process.argv.slice(2);
if (!out || !tag) {
  console.error('Użycie: node scripts/pose-shots.mjs <katalog-wyjściowy> <etykieta> [kandydat.json]');
  process.exit(1);
}
const env = process.env;
const pose = env.POSE ?? 'Neutral Door';
const override = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
const origin = env.ORIGIN ?? 'http://localhost:5174';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  args: env.SOFT
    ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']
    : ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({
  baseURL: origin,
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  storageState: {
    cookies: [],
    origins: [
      {
        origin,
        localStorage: [
          { name: 'tunnel.scenery', value: '{"hall":"none"}' },
          ...(env.AVATAR ? [{ name: 'tunnel.avatars', value: JSON.stringify(Array(4).fill(env.AVATAR)) }] : []),
        ],
      },
    ],
  },
});
const page = await context.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));

if (override) {
  await page.route('**/api/poses/', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const res = await route.fetch();
    const list = await res.json();
    for (const r of list) if (r.name === pose) r.data = { ...r.data, ...override };
    await route.fulfill({ response: res, json: list });
  });
}

await openStudio(page);
await page.getByRole('button', { name: pose, exact: true }).click();
await page.waitForTimeout(1500);

const strip = page.locator('.camstrip');
await strip.getByRole('button', { name: /Warstwy/ }).click();
for (const name of [/Szyba/, /Tor/]) {
  const layer = strip.getByRole('button', { name });
  if ((await layer.getAttribute('aria-pressed')) === 'true') await layer.click();
}
await page.keyboard.press('Escape');

await page.getByRole('tab', { name: 'Waypoint', exact: true }).click();
await page.getByLabel('Obrót w tunelu (kurs) — suwak').fill('0');
await page.getByRole('tab', { name: 'Pozycja ciała', exact: true }).click();

if (env.AXES) {
  await page.locator('.group__head', { hasText: 'Ciało' }).click();
  const [pitch, yaw, roll] = (env.BODY ?? '').split(',');
  if (pitch) await page.getByLabel('Pochylenie przód-tył (X) — suwak').fill(pitch);
  if (yaw) await page.getByLabel('Obrót lewo-prawo (Y) — suwak').fill(yaw);
  if (roll) await page.getByLabel('Przechył na boki (Z) — suwak').fill(roll);
}

const PRESETS = { przod: 'Przód', bok: 'Bok', gora: 'Góra', swobodna: 'Swobodna' };
const canvas = page.locator('.scene-wrap canvas');
for (const shot of (env.VIEWS ?? 'przod,bok').split(',')) {
  await strip.getByRole('radio', { name: PRESETS[shot] }).click();
  await page.waitForTimeout(1800); // przejazd kamery — kółko myszy w jego trakcie przepada
  const box = await canvas.boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  await page.mouse.move(cx, cy);
  for (let i = 0; i < Number(env.ZOOM ?? 15); i++) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(700);

  // Kamera celuje w środek komory, a flyer stoi na siatce: przesuwamy kadr w górę prawym przyciskiem.
  const pan = Number(env.PAN ?? 235);
  await page.mouse.move(cx, cy + pan / 2);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(cx, cy - pan / 2, { steps: 12 });
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(1500);

  const width = Number(env.CROP ?? 420);
  const clip = { x: cx - width / 2, y: box.y, width, height: box.height };
  const target = path.join(out, `${tag}-${shot}.png`);
  await page.screenshot({ path: target, ...(env.FULL ? {} : { clip }) });
  console.log(target);

  const orbit = Number(env.ORBIT ?? 0);
  for (let k = 1; k <= orbit; k++) {
    // Przeciągnięcie obok sylwetki (na niej łapią się uchwyty stawów); pełna wysokość płótna to pełny obrót.
    const [x, y] = [box.x + 60, box.y + box.height - 60];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + box.height / orbit, y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(700);
    const turned = path.join(out, `${tag}-${shot}-${String(k).padStart(2, '0')}.png`);
    await page.screenshot({ path: turned, ...(env.FULL ? {} : { clip }) });
    console.log(turned);
  }
}
await browser.close();
