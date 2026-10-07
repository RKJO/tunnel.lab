# Sekwencja, Figura, Pula — model danych

**Data:** 2026-09-23 · **Wersja:** v2 (po przeglądzie wieloagentowym: 140 znalezisk,
poprawki naniesione) · **Status:** do przeglądu właściciela · **Ścieżka:** architektoniczna
(spec → plan → implementacja)

Kontekst: `docs/plan.md` („Model danych: Pozycja → Tor → Sekwencja"), handoff
2026-09-22 (konsolidacja zamknięta, Sekwencja jest priorytetem #1). Katalog
treści do zasilenia bazy: `docs/katalog-figur.md`. Plan:
`docs/superpowers/plans/2026-09-23-sekwencja-etap-a.md`.

## Cel

Umieć ułożyć, odtworzyć i zapisać **cały przelot zawodniczy** — np. Speed
Routine D2W: wejście → S-1 → przejście → V-3 → M-5 → przejście, ×3 → wyjście —
dla 1, 2 i 4 flyerów. Docelowo (etap B) losować takie przeloty z puli jak
generator https://www.dynamicflying.com/generator/ albo wybierać je ręcznie.

## Słownik (FAI ↔ tunnel.lab)

Nazwy za regulaminem FAI Dynamic 2026 (`2.3`–`2.10`, Annex A/B), FS/VFS 2026
(`2.2`, `2.7`, `2.13`) i Solo Speed.

| FAI | tunnel.lab (UI) | w kodzie | Znaczenie |
|---|---|---|---|
| Move (static pose) | **Pozycja** | `Pose` | konfiguracja ciała, bez czasu |
| — | **Tor** | `Clip` | ścieżka JEDNEGO flyera: waypointy w czasie |
| Pattern / random / block | **Figura** | `Formation` (tabela `library_formation`) | 1, 2 albo 4 flyerów, każdy na Torze, z przesunięciem w miejscu i czasie |
| Compulsory Transition / Inter | **Przejście** | `Formation`, `group: "transition"` | Figura łącząca dwie inne |
| Routine / Sequence | **Sekwencja** | `Sequence` | kroki (Figury) po kolei, z położeniem każdego kroku |
| Dive Pool | **Pula** | `Pool` (etap B) | nazwany zbiór Figur w grupach, źródło losowania |
| Orientation (Annex B A-1…A-5) | **orientacja** Pozycji | `orientation` | która część ciała prowadzi pod strugę |
| — (IBA Static/Dynamic/Formation, FAI dyscypliny) | **Dyscyplina** | `Discipline` | dział: Static, Dynamic, FS, VFS |

Klasa i moduły w kodzie zostają `Formation` / `formation.js` — „Figura" to nazwa
w UI i w dokumentach. Zmiana nazwy klasy dotykała ~15 plików bez zysku, a tabela
i tak musiałaby zostać (rollback).

## Ustalenia z właścicielem (sesja 2026-09-23)

1. **Kategoria Pozycji to orientacja** i zostaje twardą listą w kodzie
   (fizyka wiatru `src/scene/windIdle.js:93` dobiera po niej profil):
   `belly | back | head-up | head-down | side | door`.
   - `sit` → `head-up` (nazwa FAI i IBA; sit i knee flying to pozycje w tej orientacji).
   - `dynamic` wypada — to dyscyplina, nie orientacja (odczyt starego rekordu: `belly`).
   - **Layout NIE jest orientacją** (FAI: kształt ciała, oś głowa-ogon obejmuje nogi) —
     to sylwetka w przejściu (head-down ↔ head-up, belly ↔ back).
   - `side` wchodzi (FAI A-3 Sideways), bez własnych pozycji na start.
2. **Dyscyplina to tabela** edytowalna w adminie (punkt 1 planu: „działy jako dane").
   Podpina się do Figur i Sekwencji, nie do Pozycji (neutral belly jest wspólny dla Static i FS).
3. **Formation ewoluuje w Figurę**, nie znika. Dochodzi: kod regulaminowy, grupa,
   dyscypliny i **przesunięcie w czasie `dt`** per flyer („follow the leader" w Snake'ach).
4. **Sekwencja skleja kroki w czasie na styk, a w miejscu — doklejając kolejny krok do
   końca poprzedniego albo zostawiając go tam, gdzie go nagrano** (ustalenie 11).
   Luka albo niezgodna orientacja, której nie zamyka dolot, to ostrzeżenie do
   poprawienia, nie coś, co player zgaduje.
5. **Przejście to Figura** (`group: "transition"`) — w FAI przejścia są nazwane i
   powtarzalne („z dowolnego head-down Snake do dowolnego Vertical").
6. **Zbiory:** proste przekroje (orientacja, dyscyplina, grupa, liczba flyerów) to
   filtry, nie tabele. **Pula** to osobny byt, bo jest ręcznie wybranym podzbiorem
   (Intermediate ⊂ Open — patrz katalog) i źródłem losowania.
7. **Lustro na kroku, nie osobne Figury.** FAI Annex A1: Snake idzie w lewo „in the
   first and third Snake (right in the second Snake)". **Runda 2 leci w lustrze
   w całości**: Snake, przejście do Verticala, Vertical, Mixer i przejście Mixer→Snake
   na jej końcu. Wejście i wyjście bez lustra. Kroki są **jawne** — bez `repeat`;
   „powtórz ×3 z lustrem w środku" to przycisk edytora, który generuje kroki.
   Lustro odbija **tor i kurs**; odbicie sylwetki (lewa ↔ prawa strona ciała) i chwyty
   FS/VFS to osobny temat, poza etapem A.
8. **Katalog jest wspólny, edycja przez kopię.** Figury/Tory/Pozycje z katalogu
   należą do właściciela i są `published`; inni używają ich w swoich Sekwencjach,
   a zmieniają przez „Kopiuj do siebie" (mechanizm `unique_slug` już to umie).
   Druga kopia tego samego rekordu → 409 (nie nadpisuje pracy na pierwszej).
9. **Nawigacja: zaznacz → otwórz → wróć.** Klik w krok Sekwencji **zaznacza** go
   (pola kroku, pierścień obrotu w scenie, przewinięcie czasu). **„✎ Otwórz"** (albo
   dwuklik) wchodzi w Figurę tego kroku, klik we flyera — w jego Tor w obecnych
   zakładkach Ciało / Tor / Waypoint. Okruszki u góry sceny: „Sekwencja „X" › S-1
   (w lustrze) › Tor P#1"; okruszek „Sekwencja" wraca do całości, okruszek „Figura"
   (w widoku Sekwencji) wraca do zwykłej edycji bez zamykania Sekwencji.
   Player gra to, co widać (Figurę albo całą Sekwencję), a pasek czasu pokazuje
   odpowiednio Tor albo całą Sekwencję z podziałem na kroki.
10. **Edycja z Sekwencji NIE zmienia zapisanego Toru; lokalna wersja należy do KROKU.**
    Otwarty krok pokazuje się **tam, gdzie leci w Sekwencji** (po lustrze, doklejeniu
    i obrocie). Pierwsza zmiana waypointu robi `step.local` — pełne kopie Torów
    **wszystkich flyerów kroku tak, jak lecą** (współrzędne komory), także nieruszonych:
    inaczej nieruszeni flyerzy przypiętego kroku straciliby lustro, doklejenie i obrót
    — a krok zostaje **przypięty** (📍): jego miejsce ustaliła ręka. Oryginał w bibliotece nietknięty; jego późniejsze
    poprawki NIE trafiają do kroku z lokalną wersją (świadomy koszt).
    Akcje przy kroku:
    - **„Odepnij"** — krok znów doklejany do końca poprzedniego: przesuwa się całość,
      kształt z ręki zostaje;
    - **„Przywróć oryginał"** — kasuje `local`, zdejmuje przypięcie;
    - **„Zapisz jako nowy Tor"** (np. Head down 360 z Layoutu) — nowy rekord
      w bibliotece, lokalna wersja kroku zostaje;
    - **„Zastosuj do powtórzeń"** — kopiuje `local` do pozostałych kroków z tą Figurą,
      do kroku o innym `mirror` odbite; kopie są doklejane (nie przypięte), żeby
      trafiły tam, gdzie leci ich krok.

    W trybie kroku: „Aktualizuj"/„Nadpisz" oryginału jest zablokowane (Tor zapisuje
    się tylko pod nową nazwą, Figura wcale), rozstaw i opóźnienie flyerów są
    zablokowane (należą do Figury), kolejność kroków też (najpierw wróć do Sekwencji).
    Edycja Toru otwartego z biblioteki (nie z Sekwencji) działa jak dotąd i zmienia
    go wszędzie — UI mówi „ten Tor jest w 3 Figurach".
11. **Położenie i kierunek kroku.** Ten sam Tor raz leci przez środek, raz jako
    przejście z prawej połowy (Layout po Snake'u), więc krok niesie transformację,
    nie Tor:
    - **doklejanie:** cała Figura przesunięta tak, by pierwszy waypoint lidera wypadł
      w ostatnim waypoincie lidera z poprzedniego kroku; szyk flyerów zachowany.
      Pierwszy krok Sekwencji — bez przesunięcia.
    - **`pinned` (📍 „jak nagrany"):** bez obrotu i przesunięcia — dla figur
      przywiązanych do linii komory. **Dodanie kroku z Figurą z grupy snake, vertical,
      mixer albo exit przypina go domyślnie** (FAI Annex A1–A3: 0,3 m decyduje
      o przecięciu linii); przejścia, wejście i figury dowolne są domyślnie doklejane.
      Domyślna wartość ustawiana jest przy dodaniu kroku, nie przy odczycie — zmiana
      grupy Figury nie przestawia istniejących Sekwencji.
    - **`rotate` (°):** obrót całej Figury wokół jej punktu startu (start lidera po
      doklejeniu), `+` = przeciwnie do ruchu wskazówek zegara w widoku z góry
      (konwencja kursu `atan2(x, z)`). Kurs obraca się razem z torem: tory mają kursy
      wypalone przy wczytaniu (`bakeOrientation`), więc reguły inface/outface/tangent
      nie są odtwarzane — carving inface po doklejeniu patrzy w przesuniętą oś; oś
      zostaje trafiona przy `pinned` i w lustrze (płaszczyzna Sideline przechodzi
      przez oś). Ustawiany **w scenie pierścieniem obrotu na starcie kroku** (flyer
      wskazuje, dokąd poleci tor) albo **polem liczbowym**; skróty „Przez środek"
      (kierunek start→koniec lidera celuje w oś komory; nieaktywne, gdy start leży
      przy osi albo tor wraca na start — pętla nie ma kierunku) i „Odwróć" (+180°).
    - **`lead` (s, domyślnie 0):** dolot — start kroku o `lead` później; player płynnie
      przelatuje i przechodzi z pozy w pozę. Luka z `lead > 0` nie jest ostrzeżeniem.
    - Kolejność: `local` przypięty → gra jak zapisano; `local` odpięty → doklejenie bez
      obrotu; inaczej lustro → doklejenie → obrót wokół startu → dolot (obrót wokół
      punktu startu i doklejenie są przemienne).
    - Przesunięcie > 0,3 m daje informację „krok N przesunięty o X m" — figura
      zawodnicza nie odjedzie od linii po cichu. Wyjście za szybę albo pod siatkę →
      ostrzeżenie „poza komorą"; poprawka w lokalnej wersji.
    - Obrót wokół osi tunelu — pominięty (YAGNI); doklejenie + obrót wokół startu
      + lokalna poprawka pokrywają przypadki właściciela.
12. **Lot za liderem** (v2, z przeglądu). „Wspólny Tor + `dt`" działa tylko przy
    **przesunięciu 0**: wtedy P#2 w chwili t+dt jest tam, gdzie P#1 w chwili t.
    Edytor Figury dostaje akcję **„Za liderem"**: wszyscy flyerzy dostają Tor lidera,
    przesunięcie lidera i opóźnienia 0, Δ, 2Δ, 3Δ (Δ z pola, domyślnie 0,8 s).
    Tory Dynamic nagrywamy przy przesunięciu 0 (we współrzędnych komory).
    Przejścia zmieniające szyk (lot za liderem ↔ para) mają osobny Tor na flyera.

## Model danych

Konwencja bez zmian (`server/library/models.py`): rekord = kopie pól do zapytań +
kompletny obiekt w `data` (JSON), kształt pilnowany przez `schema/*.json`,
referencje po slugu wewnątrz JSON-a. **Źródłem prawdy jest `data`**; kolumny-kopie
(`orientation`, `group`, `code`, `count`) służą adminowi i filtrom, są tylko do odczytu
i każda twarda walidacja czyta `data`.

```
Discipline ◄──M2M── Formation (Figura) ◄──steps── Sequence ──M2M──► Discipline
                       │ flyers[].clipId
                       ▼
                     Clip ── waypoints[].poseId ──► Pose (orientation)

Pool (etap B) ── groups{…: [kod Figury]} ──► Formation
```

### Pose — zmiana

- **`orientation`** (kolumna-kopia + pole w `data`), wartości jak w ustaleniu 1.
  Wdrożenie A1 tylko ją czyta (alias ze starej `category`); zapis `orientation`
  wchodzi we wdrożeniu B. Kolumna `category` zostaje na zawsze — stary kod po
  rollbacku jej wymaga.

### Discipline — nowa tabela (zwykłe kolumny, bez `data`)

| pole | typ | uwagi |
|---|---|---|
| `slug` | slug, unique | `static`, `dynamic`, `fs`, `vfs` |
| `name` | text | „Body Flight (Static)", „Dynamic", „FS", „VFS" |
| `order` | int | kolejność w UI |

Seed w migracji danych. Bez autora — to słownik całej apki. Tylko do odczytu przez API.

### Formation (Figura)

Tabela `library_formation` bez zmian nazwy. Kolumny-kopie z `data`: `label`, `group`,
`code`, `count`; plus `disciplines` (M2M do `Discipline`, poza JSON-em, bez FK w bazie —
stary kod po rollbacku nie zna tej tabeli i musi móc usunąć Figurę).

`data`:
```js
{
  id: "s1-d2w",
  label: "S-1 Head-down Inface Snake",
  code: "S-1",            // opcjonalny; wspólny dla wariantów 1/2/4 tej samej figury
  group: "snake",         // snake | vertical | mixer | transition | entry | exit
                          // | random | block | skill | free   (lista w kodzie)
  count: 2,               // 1 | 2 | 4
  flyers: [
    { clipId: "hd-inface-snake", offset: { x: 0, z: 0 }, dt: 0 },
    { clipId: "hd-inface-snake", offset: { x: 0, z: 0 }, dt: 0.8 }
  ]
}
```

- `dt` (s, ≥ 0, domyślnie 0) — start flyera względem startu Figury. Brak pola w
  starych rekordach = 0 (wstecznie zgodne). Odtwarzanie samej Figury i wybór
  waypointu uwzględniają `dt` (flyer stoi na zaznaczonym uchwycie).
- Stare Formacje bez `group`/`code` dostają `group: "free"` przy odczycie, nie migracją.
- **Orientacja wejścia i wyjścia Figury jest wyliczana**, nie zapisywana: orientacja
  Pozycji pierwszego i ostatniego waypointu Toru każdego flyera (pozycje z katalogu
  i z bazy, ze strojeniem waypointu).
- Czas Figury = `max(dt_i + clipDuration(clip_i))`.
- **Nadpisanie Figury z inną liczbą flyerów, gdy używa jej jakaś Sekwencja → 409**
  z listą Sekwencji (jak przy usuwaniu). Wariant D4W zapisuje się pod nową nazwą.

### Sequence — nowa tabela

Kolumny: `label`, `count`, `disciplines` (M2M, bez FK w bazie), plus pola `Record`
(autor, published, daty).

`data`:
```js
{
  id: "speed-d2w-s1-v3-m5",
  label: "Speed D2W: S-1 / V-3 / M-5",
  count: 2,
  steps: [                          // jawnie, w kolejności grania
    { figure: "entrance-d2w" },
    { figure: "s1-d2w", pinned: true },
    { figure: "t-hd-snake-vertical-d2w" },
    { figure: "v3-d2w", pinned: true },
    { figure: "m5-d2w", pinned: true },
    { figure: "t-mixer-hd-d2w" },
    { figure: "s1-d2w", mirror: true, pinned: true },           // runda 2 w lustrze w całości
    { figure: "t-hd-snake-vertical-d2w", mirror: true },
    …
    { figure: "layout", rotate: 180, lead: 1 },                // Layout jako przejście
    { figure: "v1-d2w", pinned: true, local: { "0": { …Tor tak, jak leci… } } }
  ]
}
```

Krok: `figure` (slug, wymagany), `mirror` (bool), `pinned` (bool), `rotate` (°),
`lead` (s ≥ 0), `local` (numer flyera `< count` → Tor w kształcie `clip.schema.json`
bez `id`/`label`, czasy ściśle rosnące, walidowany jak Tor, łącznie z `poseId`).
Brak pola = wartość domyślna (`false`/`0`/brak lokalnej wersji).

- `mirror` — odbicie wszystkich Torów kroku względem pionowej płaszczyzny Sideline:
  start dalej przy Start Sideline, kierunek carvingu odwrócony. Kurs (`heading`) i
  `offset.x/z` odbijane razem z pozycją; `dt` bez zmian.
- Wejście i wyjście to zwykłe kroki (grupy `entry` / `exit`) — bez osobnych pól.

Walidacja (schemat + serializer): każda Figura z `steps` istnieje i ma `data.count`
równe `count` Sekwencji; lokalne wersje mają kształt Toru, rosnące czasy, znane
`poseId` i numer flyera `< count` — to jedyne twarde błędy. Wszystko inne to ostrzeżenia.

**Strażnicy usuwania** (409 z listą użyć, jak dziś przy Pozycji):
Pozycja użyta w Torze **albo w lokalnej wersji kroku Sekwencji**; Tor użyty w Figurze;
Figura użyta w Sekwencji.

### Pool — etap B (tu tylko kształt, żeby model go nie blokował)

```js
{
  id: "dynamic-2w-4w-open",
  label: "D2W & D4W",
  disciplines: ["dynamic"],
  counts: [2, 4],
  draw: ["snake", "vertical", "mixer"],   // kolejność grup w jednej rundzie
  groups: { snake: ["S-1", …], vertical: ["V-1", …], mixer: ["M-1", …] }  // po KODZIE
}
```

Po kodzie, nie po slugu: ta sama pula obsługuje D2W i D4W, a Figura do rundy
dobierana jest parą (`code`, `count`) — najpierw własna kopia użytkownika,
potem opublikowany oryginał z katalogu. Losowanie jak w generatorze dynamicflying.com
(`js/generator-d2w-d4w.js`): per grupa tasowanie bez zwracania, po wyczerpaniu
grupy tasowanie od nowa. Runda = po jednej Figurze z każdej grupy w kolejności `draw`;
przejścia między nimi dobierane automatycznie po orientacji (katalog, sekcja „Przejścia").
Rundę 2 generator składa z `mirror: true` na każdym kroku ciała rundy.
Solo Speed ma inną budowę (Mixer ×2 z osobnymi przejściami między Mixerami) —
katalog §3 „Solo Speed"; klucz (`code`, `count`) wymaga tam rozróżnienia Mixer 1/2
(do rozstrzygnięcia w etapie B).

**Rozstrzygnięte w etapie B:** spec `2026-10-02-etap-b-pula-generator-design.md` — Pula jako
tabela (bez `draw`, `disciplines`), stałe kody przejść/wejścia/wyjścia, budowa rundy, dobór Figur
i brakujące kroki (decyzje D1–D18 do potwierdzenia przez właściciela).

## Player Sekwencji

Oś czasu budowana **per flyer**, bo `dt` ciągnie się przez kroki (P#2 kończy
Snake'a 0,8 s po P#1):

1. Tory kroku: `step.local[flyer]` albo Tor z biblioteki po transformacji
   z ustalenia 11. Przed transformacją każdy Tor dostaje jawny kurs na pierwszym
   waypoincie (inaczej dziedziczyłby kurs z poprzedniego kroku, a obrót i lustro
   by go pomijały); pętla jest rozwijana raz (powrót na start).
2. Lider (flyer #1) gra kroki na styk w czasie: start kroku k+1 = koniec jego Toru
   w kroku k + `lead` kroku k+1.
3. Flyer i startuje krok k w chwili `startLidera_k + dt_ik`.
4. Styk w miejscu (≤ 0,3 m) skleja punkt wspólny; przy luce koniec poprzedniego
   kroku zostaje nietknięty, a nowy startuje chwilę później (widoczny skok + ostrzeżenie).
5. **Ostrzeżenia** (lista w edytorze; nie blokują zapisu ani odtwarzania; klik
   zaznacza krok i przewija czas; grupowane po kroku i rodzaju, z listą flyerów):
   - *luka w miejscu* — koniec Toru flyera w kroku k dalej niż 0,3 m od startu jego
     Toru w kroku k+1, a krok k+1 ma `lead = 0` (stała do strojenia);
   - *luka w orientacji* — per flyer: orientacja wyjścia kroku k ≠ orientacja wejścia
     kroku k+1 (nieznana orientacja przerywa sprawdzanie, nie przenosi starej);
   - *nie zdąży* — flyer kończy krok k po swoim starcie w k+1 → dokańcza krok k,
     krok k+1 zaczyna po nim, ostrzeżenie mówi o ile;
   - *przestój* — flyer kończy krok k przed swoim startem w k+1 (bez `lead`) → stoi
     w miejscu ostatniego waypointu, ostrzeżenie mówi jak długo;
   - *poza komorą* — środek ciała na waypoincie dalej od osi niż ściana (`CHAMBER.radius`;
     nie `FLIGHT_LIMIT`, bo ta jest zachowawcza i fałszywie alarmowałaby przy pozach
     latających przy szybie) albo poniżej siatki (y < 0);
   - *brak Figury* — krok wskazuje Figurę albo Tor, którego nie ma w bibliotece, albo
     Figurę o innej liczbie flyerów; ostrzeżenie wskazuje miejsce tego kroku.
   - **Informacja** (nie ostrzeżenie): *przesunięty* — doklejenie przesunęło krok
     o więcej niż 0,3 m.
6. Suwak czasu i undo działają na całej Sekwencji; edycja Toru/Figury dalej
   w obecnych zakładkach.
7. Widok Sekwencji rysuje tory bez uchwytów waypointów (tylko linia) — w D4W ze
   Speed Routine to ~1300 uchwytów, których i tak nie da się tam edytować.

## UI — minimum etapu A

**Przed kodem UI: klikalna makieta** (desktop i telefon 400 px, Speed Routine
z 17 krokami i kilkoma ostrzeżeniami) iterowana z właścicielem — tak jak
2026-09-14 i 2026-09-16. Poniżej zakres, nie układ.

- Biblioteka (panel boczny) dostaje sekcje **Figury** (zamiast „Formacje") i **Sekwencje**,
  z filtrami: grupa i liczba flyerów (domyślnie wszystkie; dyscyplina i orientacja —
  etap B razem z pulą). Wiersz Figury pokazuje kod i liczbę flyerów.
- Zapis Figury: pola kod, grupa, dyscypliny; `dt` per flyer w tym samym miejscu co
  `offset`; akcja „Za liderem" (ustalenie 12).
- Edytor Sekwencji: lista kroków z numerami (dodaj Figurę z biblioteki, usuń, ↑↓);
  na zaznaczonym kroku: lustro, 📍 przypięcie, kąt obrotu z „Przez środek" /
  „Odwróć", dolot (s), „✎ Otwórz"; przycisk „powtórz ×3 z lustrem w środku";
  lista ostrzeżeń i informacji; zapis z trybami Zapisz / Aktualizuj / Nadpisz
  (jak przy Torach); „Zamknij sekwencję".
- Pasek pod sceną w widoku Sekwencji: oś czasu całej Sekwencji z podziałem na kroki,
  odtwarzanie i przewijanie całości; zakładki edycji Toru schowane.
- Scena w widoku Sekwencji: pierścień obrotu na starcie zaznaczonego kroku
  (ustawia `rotate`, tor obraca się na żywo; duży obszar chwytu na dotyku).
- Nawigacja z okruszkami (ustalenie 9); przy Torze użytym w kilku Figurach
  licznik „w N Figurach".
- Lokalna wersja (ustalenie 10): znacznik „✎ zmieniony tutaj", „Odepnij",
  „Przywróć oryginał", „Zapisz jako nowy Tor", „Zastosuj do powtórzeń".
- „Kopiuj do siebie" na cudzej Figurze / Torze / Sekwencji (ustalenie 8);
  „Nadpisz"/„Aktualizuj" dotyczy tylko własnych rekordów.
- Błędy 409 z serwera (rekord w użyciu, kopia już istnieje) jako czytelny baner.
- Niezapisana Sekwencja chroniona ostrzeżeniem przed zamknięciem karty.
- Pozycja: przełącznik orientacji zamiast kategorii (`src/ui/SavePose.jsx`) — wdrożenie B.

### Decyzje z makiety (2026-09-24)

Makieta: https://claude.ai/artifact/JusGnx5sW3QspDPn4V7j93 (desktop 1440 × 900 i telefon
400 px, Speed Routine D2W, 17 kroków).

13. **Pola zaznaczonego kroku są w pasku pod sceną**, nie w panelu — zgodnie z zasadą
    z 2026-09-16 „panel = biblioteka, dolny pasek = aktywna edycja". W trybie Sekwencji
    pasek ma: tytuł kroku z metą (grupa, orientacja wejścia → wyjścia, czas, dolot),
    ⇋ Lustro, 📍, obrót (°) z „Przez środek" / „Odwróć", dolot (s), „✎ Otwórz", ↑ ↓ ×,
    Cofnij / Ponów; pod spodem akcje lokalnej wersji (Odepnij, Przywróć oryginał, Zapisz
    jako nowy Tor, Zastosuj do powtórzeń), dalej oś całości i odtwarzanie. Lista kroków
    w panelu zostaje zwarta (numer, kod, nazwa, znaczniki ⇋ 📍 obrót dolot ✎ !), pod nią
    ostrzeżenia i zapis.
14. **Otwarty krok blokuje wszystkie ustawienia kroku** (kolejność, lustro, 📍, obrót,
    dolot, ×3, dodawanie kroków), nie tylko kolejność i rozstaw z ustalenia 10: krok
    nie przesuwa się pod ręką w trakcie edycji waypointów, a lokalna wersja gra „jak
    leci", więc lustro i obrót by na nią nie działały. W trybie kroku pasek pokazuje
    zakładki Toru, więc pól kroku po prostu nie widać.
15. **Telefon: zaznaczenie kroku zwija szufladę** (48 %, jak w reszcie apki) — widać scenę
    z pierścieniem, a pola kroku są w pasku.
16. **Flyer w otwartym kroku:** klik we flyera w scenie (ustalenie 9) **i** przełącznik
    „Tor [P#1][P#2]…" jako ostatni okruszek — na telefonie bez celowania w postać.
17. **„×3 z lustrem w środku" odbija lokalną wersję w rundzie 2** (tak jak „Zastosuj do
    powtórzeń"), runda 3 dostaje ją bez zmian. Jedna reguła zamiast dwóch. Zmienia A1:
    `repeatWithMirror` przyjmuje `frontOf` i odbija `local` jak `applyToRepeats`
    (test „×3: odbita kopia gubi lokalną wersję…" do odwrócenia). „×3" działa na
    Sekwencji z jedną rundą; gdy jest już krok w lustrze — przycisk wyłączony.
18. **Liczba flyerów nowej Sekwencji = liczba flyerów pierwszej dodanej Figury.** „Nowa"
    o nic nie pyta; biblioteka wyszarza „+" przy Figurach z inną liczbą flyerów.
19. Drobne, zgodne ze specem, ustalone w makiecie: „Przywróć oryginał" kasuje `local`
    i odpina krok; klik w tor w widoku Sekwencji zaznacza krok i przewija czas do tego
    miejsca; „Nadpisz" Sekwencji z potwierdzeniem; cudza Figura/Sekwencja zapisuje się
    jako własna („Zapisz jako moją…"), nie „Aktualizuj"; „Za liderem" daje wszystkim
    przesunięcie lidera; 409 przy usuwaniu Figury: nazwy własnych Sekwencji + liczba
    cudzych, przy usuwaniu Toru: lista Figur.

## Wdrożenie (migracje wstecznie zgodne)

Trzy wdrożenia, każde z działającym rollbackiem (= ponowne odpalenie poprzedniego
zielonego pipeline'u; stary kod na NOWYM schemacie bazy):

1. **A1 — backend, dane, player (niewidoczne dla użytkownika).** Nowe tabele
   `Discipline`, `Sequence`; M2M dyscyplin bez FK; kolumny-kopie z `db_default`
   (stary kod robi INSERT bez nich); odczyt `orientation` z aliasem; schemat pozy
   przyjmuje wartości z obu list. Front A1 niczego nowego nie pokazuje.
2. **A2 — UI** (edytor Figury, tryb i edytor Sekwencji, pasek, okruszki, e2e).
3. **B — zapis `orientation`** zamiast kategorii (przełącznik w `SavePose`,
   migracja danych `data.orientation`). Kolumna i pole `category` dalej zapisywane
   (wartość zgodna ze starą listą: `head-up` → `sit`), żeby rollback do A1/A2
   umiał zapisać każdą pozę. Zależy tylko od A1.

**Reguła:** nowa kolumna NOT NULL na istniejącej tabeli = `db_default` (albo `null=True`);
Django `default=` działa tylko po stronie Pythona.
**Kolejność w CI:** front ląduje dopiero po udanym `migrate` i restarcie serwera.
**Ograniczenia okna rollbacku A1** (do handoffu): stary front przy nadpisaniu Figury
gubi `dt`/`group`/`code`; usunięcie konta z Sekwencjami z admina wymaga ręcznego
sprzątnięcia Sekwencji.

## Testy

- Serwer: walidacja Sekwencji (brak Figury, zły `count`, zły kształt `local`,
  nierosnące czasy i nieznany `poseId` w `local`, numer flyera poza `count` → 400),
  M2M dyscyplin, alias `sit`, stare Formacje bez `dt/group` przechodzą; zapis
  Sekwencji z `local` nie zmienia rekordu Toru; upsert aktualizuje kolumny-kopie;
  stary kod (modele historyczne) robi INSERT/DELETE na nowym schemacie; migracja
  wypełnia kolumny istniejących rekordów; strażnicy usuwania (Pozycja w `local`,
  Tor w Figurze, Figura w Sekwencji) i zmiany `count` używanej Figury → 409;
  „Kopiuj do siebie" daje nowy slug i autora, oryginał nietknięty, druga kopia → 409.
- Player (`node --test`): oś czasu per flyer z `dt`; każde ostrzeżenie na minimalnym
  przykładzie; czas Figury = max(dt + długość); doklejenie przesuwa start na koniec
  poprzedniego z zachowaniem szyku, `pinned` nie przesuwa i nie ucina poprzedniego
  kroku; `rotate` obraca tor i kurs wokół startu, także toru bez jawnego kursu;
  `lead` daje płynny dolot bez ostrzeżenia o luce; `local` gra jak zapisano, odpięty
  dokleja się; `mirror` odwraca kierunek carvingu i kurs zgodnie z torem; podwójne
  lustro = tożsamość; brakujący krok wskazuje swoje miejsce.
- Operacje na krokach (`node --test`): dodanie z domyślnym przypięciem wg grupy,
  ×3 z lustrem (odbity `rotate` ze zmianą znaku), „Zastosuj do powtórzeń".
- e2e: złożyć Sekwencję z dwóch Figur, odtworzyć, zobaczyć informację o przesunięciu
  przy doklejonym kroku i ostrzeżenie o luce przy przypiętym; edycja waypointu
  w kroku nie zmienia Toru w bibliotece; metadane Figury wracają po przeładowaniu.

## Poza zakresem

- **Etap B:** Pula + generator rund (losowanie / wybór ręczny) — kształt wyżej.
- **Etap C:** treść — nagranie Pozycji, Torów i Figur z `docs/katalog-figur.md`.
  Pozycje, Tory i Figury 1-way da się nagrywać już dziś, równolegle z etapem A.
- Lustro sylwetki (strony ciała) i chwyty FS/VFS; 8-way; poziomy IBA jako pole; Freestyle.
- Ostrzeżenia domenowe na później (etap C, po nagraniu S-1): licznik przecięć linii
  Sideline/Centreline, zawrócenie kursu na styku kroków.

## Źródła

- FAI Dynamic 2-Way/4-Way 2026: https://www.dfv.aero/downloads/XwWxSR-2026_ISC_CR_Dynamic.pdf
- FAI Formation Skydiving (FS/VFS) 2026: https://www.fai.org/sites/default/files/document/file/2026_ISC_CR%20FS.pdf
- FAI Indoor Solo Speed: https://www.fai.org/sites/default/files/isc/documents/2024/2024_isc_cr_dynamic_solo-speed.pdf
- IBA Flight Skills Progression: https://www.indoorskydiving.world/iba-flight-skills-progression/
- Generator rund: https://www.dynamicflying.com/generator/
