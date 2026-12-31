/*
 * Uwagi właściciela z aplikacji (`server/library/notes.py`): co poprawić i w której sekundzie.
 *
 *   npm run uwagi [-- --plik uwagi.json]                wypisuje otwarte uwagi; --plik zapisuje je razem z rekordami
 *   npm run uwagi -- --plik uwagi.json --z-pliku        to samo z pliku pobranego na telefonie, bez klucza
 *   npm run uwagi -- --gotowe 12 --odpowiedz "…"        załatwia jedną uwagę bez zmiany rekordu
 *
 * Poprawiony rekord z tego pliku wraca przez `npm run wgraj` z polem `answers`: { "12": "co zmienione" }.
 * Klucz i adres jak w `wgraj.mjs`: WIDEO_API_TOKEN i WIDEO_API_URL.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { noteLine } from '../src/data/notes.js';
import { createRemote } from '../tools/pose-from-video/remote.mjs';

async function main() {
  const { values } = parseArgs({
    options: { plik: { type: 'string' }, 'z-pliku': { type: 'boolean', default: false }, gotowe: { type: 'string' }, odpowiedz: { type: 'string', default: '' } },
  });
  const file = values.plik && resolve(process.env.INIT_CWD ?? '.', values.plik);
  if (values['z-pliku']) {
    if (!file) throw new Error('Podaj plik: --plik uwagi.json --z-pliku');
    for (const n of JSON.parse(readFileSync(file, 'utf8')).notes) console.log(noteLine(n));
    return;
  }
  const { WIDEO_API_TOKEN: token, WIDEO_API_URL: api = 'https://app.made4.pl' } = process.env;
  if (!token) throw new Error('Brak klucza WIDEO_API_TOKEN. Bez niego właściciel pobiera plik na telefonie: Start, „Szkice i uwagi”.');
  const remote = createRemote({ api, token });
  if (values.gotowe) {
    if (!/^\d+$/.test(values.gotowe)) throw new Error('Podaj numer uwagi: --gotowe 12');
    console.log(`Załatwiona: ${noteLine(await remote.post(`/notes/${values.gotowe}/done/`, { reply: values.odpowiedz }))}`);
    return;
  }
  const pack = await remote.get('/notes/pack/');
  if (!pack.notes.length) console.log('Nie ma otwartych uwag.');
  for (const n of pack.notes) console.log(noteLine(n));
  if (file) {
    writeFileSync(file, `${JSON.stringify(pack, null, 1)}\n`);
    console.log(`${pack.records.length} rekordów → ${values.plik}`);
  }
}

main().catch((err) => {
  console.error(err.status === 403 || err.status === 401 ? 'Serwer nie przyjął klucza (WIDEO_API_TOKEN ma być kluczem konta „szkice-z-filmu”).' : err.message);
  process.exitCode = 1;
});
