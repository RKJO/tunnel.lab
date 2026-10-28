// Hero made4.pl z trzema filmami w Chrome: kolejka, najechanie, Scena, jedno okno, pauza, „mniej ruchu”.
//   node scripts/hero-check.mjs   (serwer strony: runserver z STUDIO_URL; URL=adres, OUT=katalog na zrzuty)
// Chrome z kanału, bo Chromium z Playwrighta nie odtwarza H.264.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';

const URL = process.env.URL || 'http://localhost:8000/';
const OUT = process.env.OUT || `${tmpdir()}/hero-check`;
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const state = (page) => page.evaluate(() => {
  const panes = [...document.querySelectorAll('.pane')];
  return {
    on: panes.findIndex((p) => p.classList.contains('is-on')),
    playing: panes.map((p) => !p.querySelector('video').paused),
    loaded: panes.map((p) => !!p.querySelector('video').getAttribute('src')),
    t: panes.map((p) => +p.querySelector('video').currentTime.toFixed(2)),
    btn: document.querySelector('#ctrl').getAttribute('aria-pressed'),
  };
});
const fail = [];
const expect = (ok, msg) => { console.log(ok ? 'OK  ' : 'FAIL', msg); if (!ok) fail.push(msg); };

for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['tablet-poziomo', { width: 1180, height: 820 }],
  ['okno-860', { width: 860, height: 620 }], ['tablet-pion', { width: 820, height: 1180 }], ['telefon', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  let s = await state(page);
  expect(s.on === 0 && s.playing[0] && !s.loaded[2], `${name}: start gra film 1, film 3 niepobrany ${JSON.stringify(s)}`);
  await page.screenshot({ path: `${OUT}/${name}-1.png` });
  const cols = await page.evaluate(() => getComputedStyle(document.querySelector('#media')).display === 'grid');
  expect(cols === (viewport.width / viewport.height > 0.8 && viewport.width >= 820), `${name}: układ ${cols ? 'kolumny' : 'jedno okno'}`);
  const widths = () => page.evaluate(() => [...document.querySelectorAll('.pane, .bar span')].map((e) => Math.round(e.getBoundingClientRect().width)));
  if (cols) {
    const w = await widths();
    expect(Math.abs(w[0] / w[1] - 2) < 0.1 && w[1] === w[2] && w[3] === w[0], `${name}: Scena — grająca kolumna 2× szersza, pasek tak samo ${w}`);
    const fit = await page.evaluate(() => [...document.querySelectorAll('.chip')].every((c) => c.scrollWidth <= c.clientWidth
      && c.getBoundingClientRect().right <= c.parentElement.getBoundingClientRect().right));
    expect(fit, `${name}: podpisy mieszczą się w kolumnach`);
  }
  if (name === 'desktop') {
    const box = await page.locator('.pane').nth(2).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(1200);
    s = await state(page);
    const w = await widths();
    expect(w[2] > w[0] * 1.9, `${name}: Scena — kolumna pod kursorem rośnie ${w}`);
    expect(s.on === 2 && s.playing[2] && !s.playing[0], `${name}: kursor nad 3 → gra 3 ${JSON.stringify(s)}`);
    await page.screenshot({ path: `${OUT}/${name}-najechanie.png` });
    await page.mouse.move(box.x + box.width / 2, 5);  // nad paskiem nawigacji, poza kolumnami
    await page.waitForFunction(() => document.querySelectorAll('.pane')[0].classList.contains('is-on'), null, { timeout: 15000 });
    s = await state(page);
    expect(s.on === 0 && s.playing[0], `${name}: po zjechaniu 3 dogrywa i wraca 1 ${JSON.stringify(s)}`);
    await page.click('#ctrl');
    await page.waitForTimeout(600);
    s = await state(page);
    const dim = await page.evaluate(() => getComputedStyle(document.querySelectorAll('.pane')[1], '::after').opacity);
    expect(s.btn === 'false' && !s.playing.some(Boolean) && dim === '0', `${name}: pauza zatrzymuje, kolumny jasne ${JSON.stringify(s)} dim=${dim}`);
    await page.screenshot({ path: `${OUT}/${name}-pauza.png` });
    await page.click('h1');
    await page.waitForTimeout(400);
    s = await state(page);
    expect(s.btn === 'false' && !s.playing.some(Boolean), `${name}: kliknięcie w nagłówek nie wznawia ${JSON.stringify(s)}`);
  } else {
    await page.waitForFunction(() => document.querySelectorAll('.pane')[1].classList.contains('is-on'), null, { timeout: 15000 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${OUT}/${name}-przejscie.png` });
    s = await state(page);
    expect(s.on === 1 && s.playing[1], `${name}: po filmie 1 gra 2 ${JSON.stringify(s)}`);
  }
  expect(!errors.length, `${name}: bez błędów JS ${errors.join(' | ')}`);
  await page.close();
}
// „Mniej ruchu”: nic nie gra, przycisk „Odtwórz”.
const rm = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
await rm.goto(URL, { waitUntil: 'networkidle' });
await rm.waitForTimeout(600);
const s = await state(rm);
expect(s.btn === 'false' && !s.playing.some(Boolean) && !s.loaded.some(Boolean), `mniej ruchu: stoi, nic nie pobrane ${JSON.stringify(s)}`);
await browser.close();
console.log(fail.length ? `${fail.length} FAIL` : 'wszystko OK');
process.exit(fail.length ? 1 : 0);
