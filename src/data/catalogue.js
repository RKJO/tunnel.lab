/**
 * Plan biblioteki (`catalogue.json`, robi go `docs/biblioteka/generator/katalog.py`): wszystko, co ma w niej być. Czego
 * jeszcze nie ma, stoi w drzewie na swoim miejscu jako „do zrobienia”, z numerem K do rozmowy. To nie rekordy: nie da się
 * ich wczytać ani opublikować, a po zapisaniu rekordu wiersz znika sam.
 */
const plain = (text) => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const codeOf = (code) => String(code ?? '').toUpperCase().replace(/[\s-]/g, '');

/** Czy rekord to ten wiersz planu: numer w pochodzeniu, kod z liczbą osób albo ta sama nazwa. */
function matches(row, record) {
  if (record.meta?.source?.catalogue) return record.meta.source.catalogue === row.id;
  if (row.count && record.count !== row.count) return false;
  if (row.code && codeOf(record.code) === codeOf(row.code)) return true;
  return plain(record.name ?? record.label) === plain(row.name);
}

/** Wiersz planu, z którego jest ten rekord. */
export const planRow = (catalogue, level, record) => catalogue.find((row) => row.level === level && matches(row, record)) ?? null;

/** Wiersze planu bez rekordu, po poziomie, w kształcie, który rozumie drzewo (`libraryTree.js`). */
export function missingRows(catalogue, records) {
  const missing = { poses: [], tracks: [], figures: [], sequences: [] };
  for (const row of catalogue) {
    if (records[row.level].some((r) => matches(row, r))) continue;
    missing[row.level].push({ ...row, label: row.name, disciplines: row.discipline ? [row.discipline] : [], todo: true });
  }
  return missing;
}

/** Szukajka: numer, kod albo kawałek nazwy. */
export const todoHit = (row, q) => !q || row.id.toLowerCase() === q || `${row.code ?? ''} ${row.name}`.toLowerCase().includes(q);
