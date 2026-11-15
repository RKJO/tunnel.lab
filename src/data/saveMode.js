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

/**
 * Cudzy, nieopublikowany Tor (np. szkic z filmu z konta „Szkice z filmu”). Figura nie zostaje na nim:
 * autor może go jeszcze zmienić albo usunąć, a publikacja Figury wciągnęłaby go kaskadą. Zapis Figury
 * robi z niego własny Tor. Opublikowany cudzy Tor zostaje, jak był.
 */
export const foreignDraft = (rec) => Boolean(rec && rec.mine === false && !rec.published);

/**
 * Plan zapisu Torów przy zapisie Figury: co zapisać i pod jaką nazwą, zanim cokolwiek pójdzie na
 * serwer. `slots` — po jednym na flyera: `{ id, dirty, clip }` (id zapisanego Toru albo `null`,
 * `dirty` jak w `trackStates`); `tracks` — lista z biblioteki. Wynik: `[{ flyers, name, update, clip }]`,
 * w kolejności pierwszego flyera; `update` to rekord do zaktualizowania pod jego nazwą albo `null`
 * (nowy rekord).
 *
 *  - czysty Tor (ma rekord, nic nie ruszono) — pomijany; wyjątek: cudzy szkic (`foreignDraft`);
 *  - własny, ruszony — aktualizacja tego rekordu;
 *  - bez rekordu, cudzy i ruszony albo cudzy szkic — nowy „<Figura> · P#n", a zajęta (własna) nazwa dostaje „ (2)", „ (3)"…
 *    — nic nie nadpisuje się po cichu;
 *  - flyerzy z tą samą referencją klipu dostają jeden wspólny rekord;
 *  - drugi flyer na tym samym rekordzie, ale z innym klipem, nie nadpisze pierwszego — dostaje własny nowy.
 *
 * Baza nazwy ≤ 100 znaków: przyrostek mieści się w 120 (`max_length` etykiety) i w 110 znakach slugu —
 * dalej każde „ (n)" dawałoby ten sam klucz i pętla nie miałaby końca (jak w `saveLocalTracks`).
 */
export function planTrackSaves(figureName, slots, tracks) {
  const plan = [];
  const taken = [...tracks];
  slots.forEach(({ id, dirty, clip }, i) => {
    const rec = tracks.find((t) => t.id === id);
    if (id != null && !dirty && !foreignDraft(rec)) return;
    const update = rec && rec.mine !== false && !plan.some((p) => p.update === rec && p.clip !== clip) ? rec : null;
    const twin = plan.find((p) => p.clip === clip && p.update === update);
    if (twin) {
      twin.flyers.push(i);
      return;
    }
    let name = update?.label;
    if (!update) {
      const base = `${figureName.slice(0, 100)} · P#${i + 1}`;
      name = base;
      for (let n = 2; slugTaken(name, taken); n++) name = `${base} (${n})`;
      taken.push({ label: name });
    }
    plan.push({ flyers: [i], name, update, clip });
  });
  return plan;
}
