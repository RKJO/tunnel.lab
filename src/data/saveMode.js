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
  const wanted = name.trim();
  // Cudzy rekord o tej nazwie nie zostanie nadpisany — serwer da mi własny slug
  // (unique_slug), więc liczą się tylko moje. Brak `mine` = mój (stare dane).
  const hit = records.find((r) => r.mine !== false && (r.label ?? r.name ?? '').trim() === wanted);
  if (!hit) return 'new';
  return hit.id === loadedId ? 'update' : 'overwrite';
}
