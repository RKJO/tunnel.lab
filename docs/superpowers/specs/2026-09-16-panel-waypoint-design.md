# Zakładki Ciało / Tor / Waypoint + rename „klatka" → „Waypoint"

Data: 2026-09-16 · gałąź: `main` · dotyczy `src/ui/*`, `src/anim/clip.js`,
`scripts/gen-schema.mjs`, `schema/clip.schema.json`, `server/library/migrations/`

## Problem

Po poprzednim redesignie (`2026-09-14-control-panel-redesign-design.md`)
sterowanie jest rozdzielone między dwa miejsca, ale wzdłuż złej osi:
strojenie ciała siedzi w 300-pikselowym panelu bocznym, a edycja toru i klatki
w dolnym pasku, w dwóch niezależnie zwijanych foldach obok siebie
(`FlightPathSection.jsx`). Instruktor nadal nie ma jednej odpowiedzi na
„gdzie jestem i co robi ten element" — panel miesza to, co zapisane, z tym,
co właśnie edytowane.

Druga, niezależna sprawa: nazwa **„klatka"**. W aplikacji o ciele człowieka
myli się z klatką piersiową. Właściciel — instruktor — używa w żargonie
terminu z nawigacji i lotnictwa: **waypoint**.

## Kierunek (ustalony 2026-09-16, `docs/plan.md`)

- **Panel boczny = biblioteka.** Co mam zapisane: katalog pozycji, zapisane
  Tory, zapisane Formacje, ustawienia widoku.
- **Dolny pasek = aktywna edycja**, w trzech zakładkach **Ciało / Tor /
  Waypoint**. Player (nawigacja, oś czasu, odtwarzanie) zostaje wspólny dla
  wszystkich trzech, na samym dole — jedyna część poza zakładkami.

Makieta v3, iterowana na żywo z właścicielem i zatwierdzona:
https://claude.ai/artifact/3j8hyUqF1nCi5VhiYqhyKG

## Zablokowane decyzje (plan mode, 11 pytań)

1. **Zakres: tylko panel + rename.** Sekwencja (sklejanie wielu Torów) —
   pierwotnie planowana do tej samej sesji — została z niej **wycięta** przez
   właściciela i dostaje własną sesję planistyczną. Odpowiedzi o jej model
   danych zebrane mimo to i zapisane w `docs/handoff.md`.
2. **Rename pełny, łącznie ze schematem JSON**: `keys` → `waypoints` w
   `clip.schema.json`, w silniku, w nazwach funkcji, w UI i w komentarzach.
3. **Panel boczny jako czysta biblioteka**: `PoseTuner` (27 suwaków) w całości
   przenosi się do zakładki Ciało.
4. **Kontekstowe przełączanie zakładek**: chwyt uchwytu waypointu w scenie
   przełącza na zakładkę Waypoint, chwyt kończyny — na Ciało.
5. **Nowy `TrackBar` pisany od zera** pod makietę; player nietknięty.
6. **Migracja twardym cięciem**: migracja Django przepisuje dane, klient zna
   wyłącznie nowy kształt — bez czytania starego formatu.
7. **Podstawowa reguła mobilna** ≤720px przeciw kolizji paska z panelem.
8. **Bramka gotowości**: build + testy + `verify-poses` · ręczne QA właściciela
   w przeglądarce · naprawa eslint dla `.jsx` · push + handoff.

Decyzje 2 i 5 zapadły **wbrew rekomendacji asystenta** (zmiana łamiąca dane;
przepisywanie kodu, który przeszedł QA i 4 naprawy błędów) — świadomie, po
przedstawieniu kosztu. Projekt minimalizuje ryzyko obu, nie omija go.

## Architektura

### Pasek

```
TrackBar
├── head       „Tor lotu" · „Waypoint 2/4 · 1.2 s / 3.6 s" · strzałka ▼
├── tabs       [Ciało] [Tor] [Waypoint]
├── BodyTab      PoseTuner (przeniesiony z panelu bocznego)
├── TrackTab     wzorce, tryb zastąp/wstaw, wielkość toru, czas wzorca,
│                waypointów we wzorcu, Pętla
├── WaypointTab  przypisanie pozy, Wyrównaj cały tor / resztę,
│                x / z / wysokość, kurs waypointu, rozłóż orientację
└── player     TrackTimeline + AnimationSection — BEZ ZMIAN
```

`TrackTab` i `WaypointTab` to zawartość dzisiejszych dwóch `<details>` z
`FlightPathSection.jsx` — ten plik **już** ma dokładnie ten podział, tylko w
gorszym opakowaniu. Przepisujemy strukturę i layout; logika wewnątrz sekcji
(zakresy suwaków z `waypointLimit`, `poseIdAt` dla pozycji odziedziczonej,
warunki `disabled`) przenosi się dosłownie, z pliku, nie z pamięci. Po
przepisaniu `FlightPathSection.jsx` znika.

### Granica danych

`clip.waypoints` zastępuje `clip.keys` w całym łańcuchu: generator schematu →
schemat → walidacja serwera → silnik → UI. Jedno miejsce prawdy pozostaje bez
zmian: `schema/*.json` jest **generowany** przez `scripts/gen-schema.mjs`
(`npm run schema`), nigdy pisany ręcznie.

`schema/formation.schema.json` nie wymaga zmian — Formacja trzyma `clipId` +
`offset`, nie zagnieżdża torów.

### Wyjątek od renameu

`src/anim/clip.PRZED.mjs` zostaje z „klatką". To zamrożona kopia kodu sprzed
commita `05de3b8`, istniejąca wyłącznie po to, żeby `scripts/verify-poses.mjs`
mógł **zmierzyć**, że wypalenie orientacji w kąty nie zmienia wyglądu toru.
Przemianowanie jej unieważnia pomiar — kopia przestaje być kopią. Rozjazd
słownictwa jest tam zamierzony i udokumentowany w nagłówku pliku.

## Ryzyko przyjęte świadomie

**Twarde cięcie migracji.** Brudnopis w localStorage (`src/data/repo.js`) i
każda kopia bazy, która ominie migrację, przestaną się wczytywać — walidacja
odrzuci rekord bez czytelnego komunikatu dla użytkownika. Migracja ma
`reverse_code`, więc da się cofnąć, ale nie ma ścieżki „czytaj oba formaty".
Dlatego pierwszym punktem ręcznego QA jest **wczytanie toru zapisanego przed
migracją**, nie świeżo utworzonego.

**Kontekstowe zakładki.** Zakładka potrafi wyskoczyć spod palca w trakcie
czytania. Przełączenie dzieje się wyłącznie przy rozpoczęciu chwytu, nie przy
ruchu myszy — inaczej zakładka miga w trakcie przeciągania. Gdyby i tak
przeszkadzało, wyłączenie to jedna linijka.

**Przepisanie paska od zera.** `eslint` nie obejmuje dziś **żadnego** pliku
`.jsx`, więc jedyną automatyczną siatką dla przepisywanego kodu jest
`npm run build`. Dlatego naprawa konfiguracji lintera jest fazą **zerową**,
przed jakąkolwiek zmianą w `.jsx` — nie kosmetyką na koniec.

## Poza zakresem

Sekwencja i wszystko, co z niej wynika: nowy rekord w bazie, logika playera na
granicy dwóch Torów, UI do układania kolejności. Osobna sesja, osobny spec.
