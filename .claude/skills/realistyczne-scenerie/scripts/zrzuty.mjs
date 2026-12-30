// Zrzuty sceny three.js z podanych kamer albo sekund ujęcia (Playwright, uruchamiaj z katalogu projektu).
//   node zrzuty.mjs --url http://localhost:5174/ --out zrzuty --size 1200x750 \
//     --storage '{"tunnel.scenery":"{\"kind\":\"sky\"}"}' --call tunnelCamera --values '{"przod":{"position":[0,2,6],"target":[0,2,0],"fov":50}}'
// `--call` to funkcja w `window`, którą aplikacja wystawia do strojenia (Made4: `tunnelCamera({…})`, `tunnelJump(sekunda)`).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';

const { chromium } = createRequire(`${process.cwd()}/`)('@playwright/test');
const { values: o } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:5174/' },
    out: { type: 'string', default: 'zrzuty' },
    size: { type: 'string', default: '1200x750' },
    storage: { type: 'string', default: '{}' },
    call: { type: 'string', default: 'tunnelCamera' },
    values: { type: 'string', default: '{}' },
    hide: { type: 'string', default: '' }, // selektor CSS elementów interfejsu do schowania
    wait: { type: 'string', default: '2500' },
    browser: { type: 'string', default: process.env.CHROMIUM_PATH ?? '' },
  },
});
const [width, height] = o.size.split('x').map(Number);
mkdirSync(o.out, { recursive: true });
const browser = await chromium.launch({
  executablePath: o.browser || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], // działa też bez karty graficznej
});
const context = await browser.newContext({ viewport: { width, height } });
await context.addInitScript((s) => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)), JSON.parse(o.storage));
const page = await context.newPage();
page.on('pageerror', (e) => console.error('błąd strony:', e.message));
await page.goto(o.url);
await page.waitForFunction((f) => typeof window[f] === 'function', o.call, { timeout: 120_000 });
if (o.hide) await page.addStyleTag({ content: `${o.hide}{display:none!important}` });
for (const [name, value] of Object.entries(JSON.parse(o.values))) {
  await page.evaluate(([f, v]) => void window[f](v), [o.call, value]);
  await page.waitForTimeout(Number(o.wait));
  await page.screenshot({ path: `${o.out}/${name}.png`, timeout: 120_000 });
  console.log(`${o.out}/${name}.png`);
}
await browser.close();
