import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { KADRY } from './kadry.mjs';

// npx vite --port 5199, potem: node docs/social/generator/kadry/shot.mjs '^r04' /tmp/kadry
const out = process.argv[3] ?? '/tmp/kadry';
const only = process.argv[2] ? new RegExp(process.argv[2]) : /./;
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 540, height: 960 } });
pg.on('pageerror', (e) => console.log('ERR', e.message)); pg.on('console', (m) => m.type() === 'error' && console.log('C', m.text().slice(0, 300)));
await pg.goto('http://localhost:5199/docs/social/generator/kadry/index.html'); await pg.waitForFunction(() => window.__set, null, { timeout: 60000 });
for (const [k, s] of Object.entries(KADRY)) {
  if (!only.test(k)) continue;
  const t0 = Date.now();
  await pg.evaluate((s) => { window.__frames0 = window.__frames ?? 0; window.__set(s); }, s);
  await pg.waitForFunction((n) => (window.__frames ?? 0) > window.__frames0 + n, s.sky ? 25 : 6, { timeout: 180000, polling: 200 });
  if (s.sky) await pg.waitForTimeout(25000);
  const d = await pg.evaluate(() => document.querySelector('canvas').toDataURL('image/jpeg', 0.88));
  writeFileSync(`${out}/${k}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
  console.log(k, Date.now() - t0, 'ms');
}
await b.close();
