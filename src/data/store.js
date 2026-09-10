/**
 * Zapis w przeglądarce.
 *
 * localStorage bywa niedostępny (tryb prywatny, zablokowane dane witryny) i
 * potrafi rzucić przy zapisie (przepełniony limit). Brak zapisu nie może
 * wywrócić aplikacji, więc każdy odczyt i zapis jest w try/catch — i to jest
 * jedyne miejsce, gdzie o tym pamiętamy.
 *
 * To brudnopis, nie źródło prawdy. Docelowo pod spodem siedzi backend, a wtedy
 * zmienia się `src/data/repo.js`, nie ten plik.
 */

export function read(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/** Zwraca `false`, gdy zapis się nie udał — wołający decyduje, czy to problem. */
export function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Nazwa nadana przez człowieka -> identyfikator znośny dla URL-a i bazy. */
export const slug = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'bez-nazwy';
