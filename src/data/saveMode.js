/**
 * Co zrobi zapis pod tą nazwą: nowy rekord, aktualizacja wczytanego, czy nadpisanie innego.
 *
 * Serwer robi upsert po slugu liczonym z nazwy (`server/library/serializers.py`),
 * więc o tym, czy nadpisujesz, decyduje sama nazwa — a użytkownik tego nie widzi.
 * Pole nazwy startuje puste, więc domyślnie powstawał duplikat, a trafienie w starą
 * nazwę po cichu kasowało wcześniejszą pracę. Ta funkcja istnieje po to, żeby
 * przycisk mógł się nazywać tak, jak to, co zaraz zrobi.
 *
 * `records` to lista z pamięci: tory mają `label`, pozycje `name` — stąd odczyt obu.
 *
 * ponytail: porównujemy po nazwie na liście z pamięci, nie po slugu z serwera.
 * Druga zakładka może zdążyć zapisać rekord, którego ta lista nie zna — wtedy "new"
 * okaże się nadpisaniem. Przy jednym instruktorze to nie boli; gdy zacznie, pytać
 * serwer o slug przed zapisem.
 */
export function saveMode(name, records, loadedId) {
  const hit = ownHit(name, records);
  if (!hit) return 'new';
  return hit.id === loadedId ? 'update' : 'overwrite';
}

/**
 * Klucz nazwy = slug, który policzy serwer (`unique_slug` w server/library/models.py:
 * `slugify(polish_to_ascii(name))[:110]`). Dwie nazwy o tym samym kluczu to ten sam
 * rekord — serwer przy WŁASNYM slugu robi upsert, więc „nowy" Tor nadpisałby stary.
 * Django slugify: NFKD i wyrzucenie nie-ASCII (stąd jawne ł→l — jako jedyne z polskich
 * nie ma rozkładu), małe litery, interpunkcja USUNIĘTA, spacje i „-" zwinięte do „-",
 * bez „-"/„_" na brzegach.
 */
export function slugKey(name) {
  const ascii = name.replace(/[łŁ]/g, 'l').normalize('NFKD').replace(/[\u0080-\uffff]/g, '');
  const slug = ascii.toLowerCase().replace(/[^\w\s-]/g, '').replace(/[-\s]+/g, '-').replace(/^[-_]+|[-_]+$/g, '');
  return slug.slice(0, 110) || 'unnamed';
}

/**
 * MÓJ rekord (upsert), na który trafi zapis pod tą nazwą: ta sama etykieta po kluczu
 * albo mój slug równy kluczowi (rekord zasiany z id wzorca, z przyrostkiem „-2").
 * Cudzy rekord nie liczy się — serwer da mi własny slug (`unique_slug`), więc go nie
 * nadpisze. Jedna funkcja dla `saveMode`, `slugTaken` i etykiet „Aktualizuj"/„Nadpisz"
 * we wszystkich czterech zapisach (Pozycja, Tor, Figura, Sekwencja) — porównanie po
 * kluczu, nie po dosłownej nazwie, żeby „snake 2 way" trafiało w „Snake 2-way".
 */
export function ownHit(name, records) {
  const key = slugKey(name);
  return records.find((r) => r.mine !== false && (slugKey(r.label ?? r.name ?? '') === key || r.id === key)) ?? null;
}

/**
 * Czy zapis pod tą nazwą trafi w MÓJ rekord (upsert): ta sama etykieta po kluczu albo
 * mój slug równy kluczowi (rekord zasiany z id wzorca, z przyrostkiem „-2").
 * Cudzy rekord nie zostanie nadpisany — serwer da mi własny slug.
 */
export function slugTaken(name, records) {
  return Boolean(ownHit(name, records));
}
