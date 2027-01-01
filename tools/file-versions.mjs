import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

/**
 * Skrót zawartości plików z `public/`, które zmieniają się bez zmiany nazwy: `{ 'samolot/burty.webp': '1a2b3c4d' }`.
 * Serwer wysyła je bez `Cache-Control`, więc przeglądarka sama decyduje, jak długo trzyma stare; nowy adres (`?v=`) to rozstrzyga.
 */
export function fileVersions(dirs = ['samolot', 'hala', 'models'], root = new URL('../public/', import.meta.url)) {
  return Object.fromEntries(
    dirs.flatMap((dir) =>
      readdirSync(new URL(`${dir}/`, root), { withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => [`${dir}/${f.name}`, createHash('sha256').update(readFileSync(new URL(`${dir}/${f.name}`, root))).digest('hex').slice(0, 8)])
    )
  );
}
