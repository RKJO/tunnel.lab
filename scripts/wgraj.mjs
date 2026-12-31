/*
 * Szkice z plików → biblioteka w aplikacji, od razu, bez PR-a i wdrożenia (`server/library/packs.py`).
 *
 *   npm run wgraj -- <plik.json | katalog>… [--sprawdz]     wysyła kluczem narzędzia; --sprawdz tylko mówi, co by weszło
 *   npm run wgraj -- <plik.json | katalog>… --plik out.json  składa jedną paczkę do wgrania z telefonu (Start, „Szkice i uwagi”)
 *
 * Pliki to wprost to, co zapisują `wideo:stala`, `wideo:wejscia` i `wzorzec.mjs`. Klucz konta `szkice-z-filmu` i adres:
 * WIDEO_API_TOKEN i WIDEO_API_URL (domyślnie https://app.made4.pl).
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createRemote } from '../tools/pose-from-video/remote.mjs';

const MARKS = ['joints', 'waypoints', 'flyers', 'steps'];
/** Rekordy z pliku: lista, jeden rekord albo obiekt z listami. Kamera filmu (`eye`) zostaje w pliku. */
export function itemsOf(json) {
  const list = Array.isArray(json) ? json : MARKS.some((k) => k in json) ? [json] : Object.values(json).filter(Array.isArray).flat();
  return list.map(({ eye: _eye, ...item }) => item);
}

/** Pliki JSON z podanych ścieżek; z katalogu bierze te, które zapisują narzędzia (`.clips.json` itd.). */
export function filesOf(paths) {
  return paths.flatMap((path) => (statSync(path).isDirectory()
    ? readdirSync(path, { recursive: true }).filter((f) => /\.(poses|clips|figures|sequences)\.json$/.test(f)).sort().map((f) => join(path, f))
    : [path]));
}

const KIND = { pose: 'Pozycja', clip: 'Tor', figure: 'Figura', sequence: 'Sekwencja' };
const WHAT = { new: 'nowe', changed: 'nowa wersja', same: 'bez zmian', skipped: 'NIE WESZŁO' };
export const lineOf = ({ kind, name, what, why, number }) => `${WHAT[what]}: ${KIND[kind]} „${name}”${number ? ` (${number})` : ''}${why ? `: ${why}` : ''}`;

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { sprawdz: { type: 'boolean', default: false }, plik: { type: 'string' } } });
  const from = (path) => resolve(process.env.INIT_CWD ?? '.', path);
  if (!positionals.length) throw new Error('Podaj pliki albo katalog: npm run wgraj -- <plik.json> [--sprawdz | --plik paczka.json]');
  const pack = filesOf(positionals.map(from)).flatMap((file) => itemsOf(JSON.parse(readFileSync(file, 'utf8'))));
  if (values.plik) {
    writeFileSync(from(values.plik), `${JSON.stringify(pack)}\n`);
    console.log(`${pack.length} rekordów → ${values.plik}. Na telefonie: Start, „Szkice i uwagi”.`);
    return;
  }
  const { WIDEO_API_TOKEN: token, WIDEO_API_URL: api = 'https://app.made4.pl' } = process.env;
  if (!token) throw new Error('Brak klucza WIDEO_API_TOKEN. Bez niego złóż paczkę: --plik paczka.json, i wgraj ją z telefonu.');
  const { items } = await createRemote({ api, token }).post(`/drafts/${values.sprawdz ? '?check=1' : ''}`, pack);
  if (values.sprawdz) console.log('Sprawdzenie, nic nie zapisane:');
  for (const item of items) console.log(lineOf(item));
  if (items.some((i) => i.what === 'skipped')) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err.status === 403 || err.status === 401 ? 'Serwer nie przyjął klucza (WIDEO_API_TOKEN ma być kluczem konta „szkice-z-filmu”).' : err.message);
    process.exitCode = 1;
  });
}
