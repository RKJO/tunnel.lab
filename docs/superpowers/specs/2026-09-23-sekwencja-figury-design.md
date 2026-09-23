# Sekwencja, Figura, Pula — model danych

**Data:** 2026-09-23 · **Status:** do przeglądu właściciela · **Ścieżka:** architektoniczna
(spec → plan → implementacja)

Kontekst: `docs/plan.md` („Model danych: Pozycja → Tor → Sekwencja"), handoff
2026-09-22 (konsolidacja zamknięta, Sekwencja jest priorytetem #1). Katalog
treści do zasilenia bazy: `docs/katalog-figur.md`.

## Cel

Umieć ułożyć, odtworzyć i zapisać **cały przelot zawodniczy** — np. Speed
Routine D2W: wejście → S-1 → przejście → V-3 → M-5 → przejście, ×3 → wyjście —
dla 1, 2 i 4 flyerów. Docelowo (etap B) losować takie przeloty z puli jak
generator https://www.dynamicflying.com/generator/ albo wybierać je ręcznie.

## Słownik (FAI ↔ tunnel.lab)

Nazwy za regulaminem FAI Dynamic 2026 (`2.3`–`2.10`, Annex A/B), FS/VFS 2026
(`2.2`, `2.7`, `2.13`) i Solo Speed.

| FAI | tunnel.lab | Znaczenie |
|---|---|---|
| Move (static pose) | **Pozycja** (`Pose`) | konfiguracja ciała, bez czasu |
| — | **Tor** (`Clip`) | ścieżka JEDNEGO flyera: waypointy w czasie |
| Pattern / random / block | **Figura** (`Figure`) | 1, 2 albo 4 flyerów, każdy na Torze, z przesunięciem w miejscu i czasie |
| Compulsory Transition / Inter | **Przejście** | Figura z grupy `transition` |
| Routine / Sequence | **Sekwencja** (`Sequence`) | wejście, kroki (Figury), powtórzenia, wyjście |
| Dive Pool | **Pula** (`Pool`) | nazwany zbiór Figur w grupach, źródło losowania — etap B |
| Orientation (Annex B A-1…A-5) | **orientacja** Pozycji | która część ciała prowadzi pod strugę |
| — (IBA Static/Dynamic/Formation, FAI dyscypliny) | **Dyscyplina** (`Discipline`) | dział: Static, Dynamic, FS, VFS |

## Ustalenia z właścicielem (sesja 2026-09-23)

1. **Kategoria Pozycji to orientacja** i zostaje twardą listą w kodzie
   (fizyka wiatru `src/scene/windIdle.js:93` dobiera po niej profil):
   `belly | back | head-up | head-down | side | door`.
   - `sit` → `head-up` (nazwa FAI i IBA; sit i knee flying to pozycje w tej orientacji).
   - `dynamic` wypada — to dyscyplina, nie orientacja.
   - **Layout NIE jest orientacją** (FAI: kształt ciała, oś głowa-ogon obejmuje nogi) —
     to sylwetka w przejściu (head-down ↔ head-up, belly ↔ back).
   - `side` wchodzi (FAI A-3 Sideways), bez własnych pozycji na start.
2. **Dyscyplina to tabela** edytowalna w adminie (punkt 1 planu: „działy jako dane").
   Podpina się do Figur i Sekwencji, nie do Pozycji (neutral belly jest wspólny dla Static i FS).
3. **Formation ewoluuje w Figurę**, nie znika. Dochodzi: kod regulaminowy, grupa,
   dyscypliny i **przesunięcie w czasie `dt`** per flyer („follow the leader" w Snake'ach).
4. **Sekwencja skleja kroki w czasie na styk, a w miejscu — doklejając kolejny krok do
   końca poprzedniego** (ustalenie 11). Luka albo niezgodna orientacja, której nie
   zamyka dolot, to ostrzeżenie do poprawienia, nie coś, co player zgaduje.
5. **Przejście to Figura** (`group: "transition"`) — w FAI przejścia są nazwane i
   powtarzalne („z dowolnego head-down Snake do dowolnego Vertical").
6. **Zbiory:** proste przekroje (orientacja, dyscyplina, grupa, liczba flyerów) to
   filtry, nie tabele. **Pula** to osobny byt, bo jest ręcznie wybranym podzbiorem
   (Intermediate ⊂ Open — patrz katalog) i źródłem losowania.
7. **Lustro na kroku, nie osobne Figury** (druga runda, 2026-09-23). FAI Annex A1:
   Snake idzie w lewo „in the first and third Snake (right in the second Snake)".
   Krok Sekwencji to `{figure, mirror}`; player odbija Tory w locie. Kroki są
   **jawne** — bez `repeat`; „powtórz ×3 z lustrem w środku" to przycisk edytora,
   który generuje kroki. To samo lustro obsłuży mirror image w FS/VFS.
8. **Katalog jest wspólny, edycja przez kopię.** Figury/Tory/Pozycje z katalogu
   należą do właściciela i są `published`; inni używają ich w swoich Sekwencjach,
   a zmieniają przez „Kopiuj do siebie" (mechanizm `unique_slug` już to umie).
9. **Edycja w głąb z okruszkami.** Klik w krok Sekwencji otwiera Figurę, klik we
   flyera — jego Tor w obecnych zakładkach Ciało / Tor / Waypoint. Okruszki
   „Sekwencja › S-1 › Tor P#1" (przy kroku w lustrze dopisek „w lustrze").
   Player gra to, co otwarte (Figurę albo całość).
10. **Edycja z Sekwencji NIE zmienia zapisanego Toru; lokalna wersja należy do KROKU**
    (druga runda, 2026-09-23 — zastępuje „zmiana działa wszędzie" i wcześniejsze
    „lokalna wersja per Figura"). Klik w krok otwiera go **tam, gdzie leci w Sekwencji**
    (po lustrze, obrocie i doklejeniu). Pierwsza zmiana waypointu robi `step.local[flyer]`
    — pełną kopię Toru **tak, jak leci** (współrzędne końcowe), a krok staje się
    **przypięty** (📍): jego miejsce ustaliła ręka, więc nic go samo nie przestawia.
    Oryginał w bibliotece nietknięty; jego późniejsze poprawki NIE trafiają do kroku
    z lokalną wersją (świadomy koszt). Akcje przy kroku: **„Odepnij"** (znów doklejany
    do końca poprzedniego — przesuwa się całość, kształt zostaje), **„Przywróć oryginał"**
    (kasuje `local`, zdejmuje przypięcie), **„Zapisz jako nowy Tor"** (np. Head down 360
    z Layoutu — nowy rekord w bibliotece), **„Zastosuj do powtórzeń"** (kopiuje `local`
    do pozostałych kroków z tą Figurą; do kroku o innym `mirror` — odbite).
    W tym trybie „Aktualizuj"/„Nadpisz" oryginału jest zablokowane.
    Edycja Toru otwartego z biblioteki (nie z Sekwencji) działa jak dotąd i zmienia
    go wszędzie — UI mówi „ten Tor jest w 3 Figurach".
11. **Położenie i kierunek kroku** (druga runda, 2026-09-23). Ten sam Tor raz leci
    przez środek, raz jako przejście z prawej połowy (Layout po Snake'u), więc krok
    niesie transformację, nie Tor:
    - **doklejanie (domyślne):** cała Figura przesunięta tak, by pierwszy waypoint
      lidera wypadł w ostatnim waypoincie lidera z poprzedniego kroku; szyk flyerów
      zachowany. Pierwszy krok Sekwencji — bez przesunięcia.
    - **`pinned` (📍 „jak nagrany"):** bez obrotu i przesunięcia — dla figur
      przywiązanych do linii (Vertical wokół Ringu). Krok z `local` jest przypięty zawsze.
    - **`rotate` (°):** obrót całej Figury wokół jej punktu startu (start lidera po
      doklejeniu); kursy `fixed` obracają się o ten sam kąt, inface/outface/tangent
      przeliczają się same. Ustawiany **w scenie pierścieniem obrotu flyera na starcie
      kroku** (flyer wskazuje, dokąd poleci tor) albo **polem liczbowym**; skróty
      „Przez środek" (kierunek start→koniec lidera celuje w oś komory) i „Odwróć" (+180°).
    - **`lead` (s, domyślnie 0):** dolot — start kroku o `lead` później; player płynnie
      przelatuje i przechodzi z pozy w pozę. Luka z `lead > 0` nie jest ostrzeżeniem.
    - Kolejność: `local` przypięty → gra jak zapisano; inaczej lustro → doklejenie → obrót
      wokół startu → dolot (obrót wokół punktu startu i doklejenie są przemienne).
    - Przesunięcie > 0,3 m daje informację „krok N przesunięty o X m" — figura
      zawodnicza nie odjedzie od Ringu po cichu. Wyjście za szybę → „poza komorą";
      poprawka w lokalnej wersji.
    - Obrót wokół osi tunelu — pominięty (YAGNI); doklejenie + obrót wokół startu
      + lokalna poprawka pokrywają przypadki właściciela.

## Model danych

Konwencja bez zmian (`server/library/models.py`): rekord = kopie pól do zapytań +
kompletny obiekt w `data` (JSON), kształt pilnowany przez `schema/*.json`,
referencje po slugu wewnątrz JSON-a.

```
Discipline ◄──M2M── Figure ◄──steps── Sequence ──M2M──► Discipline
                       │ flyers[].clipId
                       ▼
                     Clip ── waypoints[].poseId ──► Pose (orientation)

Pool (etap B) ── groups{…: [kod Figury]} ──► Figure
```

### Pose — zmiana

- `category` → **`orientation`** (pole w modelu i w `data`), wartości jak w ustaleniu 1.
- Pozostałe pola bez zmian.

### Discipline — nowa tabela (zwykłe kolumny, bez `data`)

| pole | typ | uwagi |
|---|---|---|
| `slug` | slug, unique | `static`, `dynamic`, `fs`, `vfs` |
| `name` | text | „Body Flight (Static)", „Dynamic", „FS", „VFS" |
| `order` | int | kolejność w UI |

Seed w migracji danych. Bez autora — to słownik całej apki.

### Figure — dzisiejsza Formation

Model w kodzie zmienia nazwę na `Figure`, **tabela zostaje `library_formation`**
(`Meta.db_table`) — rollback przez ponowne odpalenie poprzedniego pipeline'u
dalej działa.

Kolumny do zapytań (kopie z `data`, jak dziś `label`): `label`, `group`, `code`, `count`,
plus `disciplines` (M2M do `Discipline`, poza JSON-em).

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
  starych rekordach = 0 (wstecznie zgodne).
- Stare Formacje bez `group`/`code` dostają `group: "free"` przy odczycie, nie migracją.
- **Orientacja wejścia i wyjścia Figury jest wyliczana**, nie zapisywana: orientacja
  Pozycji pierwszego i ostatniego waypointu Toru flyera #1.
- Czas Figury = `max(dt_i + clipDuration(clip_i))`.

### Sequence — nowa tabela

Kolumny: `label`, `count`, `disciplines` (M2M), plus pola `Record` (autor, published, daty).

`data`:
```js
{
  id: "speed-d2w-s1-v3-m5",
  label: "Speed D2W: S-1 / V-3 / M-5",
  count: 2,
  steps: [                          // jawnie, w kolejności grania
    { figure: "entrance-d2w", pinned: true },
    { figure: "s1-d2w", pinned: true },
    { figure: "t-hd-snake-vertical-d2w" },
    { figure: "v3-d2w", pinned: true },
    { figure: "m5-d2w" },
    { figure: "t-mixer-hd-d2w" },
    { figure: "s1-d2w", mirror: true, pinned: true },   // drugi Snake w lustrze (FAI A1)
    …
    { figure: "layout", rotate: 180, lead: 1 },          // Layout jako przejście
    { figure: "v1-d2w", local: { "0": { …Tor tak, jak leci… } } }   // poprawiony ręcznie
  ]
}
```

Krok: `figure` (slug, wymagany), `mirror` (bool), `pinned` (bool), `rotate` (°),
`lead` (s ≥ 0), `local` (numer flyera → Tor w kształcie `clip.schema.json` bez
`id`/`label`, walidowany jak Tor, łącznie z `poseId`). Brak pola = wartość domyślna
(`false`/`0`/brak lokalnej wersji).

- `mirror` — odbicie wszystkich Torów kroku względem pionowej płaszczyzny Sideline:
  start dalej przy Start Sideline, kierunek carvingu odwrócony. Kurs (`heading`) i
  `offset.x/z` odbijane razem z pozycją; `dt` bez zmian.
- Wejście i wyjście to zwykłe kroki (grupy `entry` / `exit`) — bez osobnych pól.

Walidacja (schemat + `clean()`): każda Figura z `steps` istnieje i ma `count` równe
`count` Sekwencji, lokalne wersje mają kształt Toru i znane `poseId` — to jedyne
twarde błędy. Wszystko inne to ostrzeżenia.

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

## Player Sekwencji

Oś czasu budowana **per flyer**, bo `dt` ciągnie się przez kroki (P#2 kończy
Snake'a 0,8 s po P#1):

1. Tory kroku: `step.local[flyer]` (gra jak zapisano) albo Tor z biblioteki po
   transformacji z ustalenia 11 (lustro → doklejenie → obrót wokół startu).
2. Lider (flyer #1) gra kroki na styk w czasie: start kroku k+1 = koniec jego Toru
   w kroku k + `lead` kroku k+1.
3. Flyer i startuje krok k w chwili `startLidera_k + dt_ik`.
4. **Ostrzeżenia** (lista pod playerem, nie blokują zapisu ani odtwarzania; klik przewija czas):
   - *luka w miejscu* — koniec Toru flyera w kroku k dalej niż 0,3 m od startu jego
     Toru w kroku k+1, a krok k+1 ma `lead = 0` (stała do strojenia);
   - *luka w orientacji* — orientacja wyjścia kroku k ≠ orientacja wejścia kroku k+1;
   - *nie zdąży* — flyer kończy krok k po swoim starcie w k+1 → dokańcza krok k,
     krok k+1 zaczyna po nim, ostrzeżenie mówi o ile;
   - *przestój* — flyer kończy krok k przed swoim startem w k+1 (bez `lead`) → trzyma
     ostatni waypoint, ostrzeżenie mówi jak długo;
   - *przesunięty* — doklejenie przesunęło krok o więcej niż 0,3 m;
   - *poza komorą* — środek ciała na waypoincie dalej od osi niż ściana (`CHAMBER.radius`;
     nie `FLIGHT_LIMIT`, bo ta jest zachowawcza i fałszywie alarmowałaby przy pozach
     latających przy szybie).
5. Suwak czasu i undo działają na całej Sekwencji; edycja Toru/Figury dalej w obecnych zakładkach.

## UI — minimum etapu A

- Biblioteka (panel boczny) dostaje sekcje **Figury** (zamiast „Formacje") i **Sekwencje**,
  z filtrami: grupa i liczba flyerów (dyscyplina i orientacja — etap B razem z pulą).
- Zapis Figury: pola kod, grupa, dyscypliny; `dt` per flyer w tym samym miejscu co `offset`.
- Edytor Sekwencji: lista kroków (dodaj Figurę z biblioteki, usuń, ↑↓), na kroku:
  lustro, 📍 przypięcie, kąt obrotu z „Przez środek" / „Odwróć", dolot (s);
  przycisk „powtórz ×3 z lustrem w środku"; lista ostrzeżeń klikalnych.
- Scena w widoku Sekwencji: pierścień obrotu na starcie zaznaczonego kroku
  (ustawia `rotate`, tor obraca się na żywo).
- Nawigacja w głąb z okruszkami (ustalenie 9); przy Torze użytym w kilku Figurach
  licznik „w N Figurach".
- Lokalna wersja (ustalenie 10): znacznik „✎ zmieniony tutaj", „Odepnij",
  „Przywróć oryginał", „Zapisz jako nowy Tor", „Zastosuj do powtórzeń".
- „Kopiuj do siebie" na cudzej Figurze / Torze / Sekwencji (ustalenie 8).
- Pozycja: przełącznik orientacji zamiast kategorii (`src/ui/SavePose.jsx`).
- Kształt UI do dopracowania w planie (makieta przed kodem), nie w tym specu.

## Wdrożenie (migracje wstecznie zgodne)

1. **Deploy 1:** kod czyta `category` i `orientation`, `sit` i `head-up` (alias);
   nowe tabele `Discipline`, `Sequence`; M2M; pola `group/code` w Figure z domyślnymi.
2. **Deploy 2:** migracja danych `sit → head-up` i kopia `category → orientation`;
   kolumna `category` zostaje (nie kasujemy — zasada z handoffu).
3. `schema/*.json` regenerowane (`npm run schema`); testy `windIdle` i `repo` z nowymi kluczami.

## Testy

- Serwer: walidacja Sekwencji (brak Figury, zły `count`, zły kształt `local`,
  nieznany `poseId` w `local` → 400), M2M dyscyplin, alias `sit`, stare Formacje
  bez `dt/group` przechodzą; zapis Sekwencji z `local` nie zmienia rekordu Toru;
  usunięcie Figury użytej w Sekwencji → 409; „Kopiuj do siebie" daje nowy slug
  i autora, oryginał nietknięty, druga kopia → 409.
- Player (`node --test`): oś czasu per flyer z `dt`; każde ostrzeżenie na minimalnym
  przykładzie; czas Figury = max(dt + długość); doklejenie przesuwa start na koniec
  poprzedniego, `pinned` nie przesuwa; `rotate` obraca tor i kurs `fixed` wokół startu;
  `lead` daje płynny dolot bez ostrzeżenia o luce; `local` gra jak zapisano;
  `mirror` odwraca kierunek carvingu; podwójne lustro = tożsamość.
- e2e: złożyć Sekwencję z dwóch Figur, odtworzyć, zobaczyć ostrzeżenie o luce
  przy przypiętym kroku i brak luki przy doklejonym.

## Poza zakresem

- **Etap B:** Pula + generator rund (losowanie / wybór ręczny) — kształt wyżej.
- **Etap C:** treść — nagranie Pozycji, Torów i Figur z `docs/katalog-figur.md`
  (osobna sesja z instruktorem; prymitywy `carve`, `verticalOrbit`, `line`, `turn`
  z `src/anim/patterns.js` jako zaczyn).
- Chwyty między flyerami (FS), 8-way, poziomy IBA jako pole, Freestyle.

## Źródła

- FAI Dynamic 2-Way/4-Way 2026: https://www.dfv.aero/downloads/XwWxSR-2026_ISC_CR_Dynamic.pdf
- FAI Formation Skydiving (FS/VFS) 2026: https://www.fai.org/sites/default/files/document/file/2026_ISC_CR%20FS.pdf
- FAI Indoor Solo Speed: https://www.fai.org/sites/default/files/isc/documents/2024/2024_isc_cr_dynamic_solo-speed.pdf
- IBA Flight Skills Progression: https://www.indoorskydiving.world/iba-flight-skills-progression/
- Generator rund: https://www.dynamicflying.com/generator/
