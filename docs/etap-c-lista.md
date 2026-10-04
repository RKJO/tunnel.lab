# Etap C — lista Figur do nagrania (do odhaczania)

Lista robocza na sesje nagrań. Kody, nazwy i opisy są z `docs/katalog-figur.md` §3. Kody są
**stałe**: generator rund (etap B) dobiera Figurę po parze (kod, liczba flyerów).
Kolejność paczek jest ułożona tak, żeby jak najwcześniej dało się wylosować i zagrać **pełną
rundę** bez „?”.

Legenda: **HD** head-down · **HU** head-up · „wspólny tor + dt” = jeden Tor, flyerzy lecą za
liderem z opóźnieniem (akcja „Za liderem” w edytorze Figury).

## Jak nagrać jedną Figurę (każda pozycja listy)

1. Nagraj Tor (Tory) przy przesunięciu flyera 0, we współrzędnych komory (katalog §3, „Zasada
   nagrywania Dynamic”).
2. Zakładka **Figury** → „Kod Figury”: wpisz kod z listy. Formularz go podpowiada i sam
   ustawia grupę (snake / vertical / mixer / transition / entry / exit).
3. Liczba flyerów jak w nagłówku paczki (2 albo 4); nazwa dowolna. Snake'i: „Za liderem”.
4. Zapisz. Opublikuj, jeśli Figura ma być widoczna dla innych instruktorów — generator bierze
   cudzą Figurę tylko opublikowaną.
5. Odhacz `[x]` tutaj.

**Sprawdzenie po paczce:** Sekwencje → „Generator rund” → wybierz Pulę i 2/4-way. Linia
„W bibliotece N z 7 Figur” ma pokazywać 7 z 7 dla każdej trójki z paczki. „Ułóż Sekwencję” →
żaden krok bez „?”, odtwarzanie bez ostrzeżeń „nie zdąży” → zapisz jako wzorzec.

## Paczka 0 — Pozycje

Wszystkie 🟨 z katalogu §2 to szkice kątów, nie pomiar. Przed paczką 1 popraw co najmniej te,
których używają Figury z paczki 1:

- [ ] Head Down Neutral, Head Down Forward/Backward (Snake'i HD, Verticale, M-1)
- [ ] Neutral Sit, Head Up Forward/Backward (Snake'i HU, M-2, M-6, M-9)
- [ ] Back Layout (`back-layout`) — V-1
- [ ] Front Layout (`head-down-front-layout`) — przejścia HD↔HU
- [ ] Neutral Belly — sprawdzić duplikat (2 rekordy)

## Paczka 1 — Intermediate D2W (2 flyerów) · 18 Figur

Po niej: każda z 48 trójek Puli „D2W & D4W Intermediate” układa się bez „?” w 2-way.

Wejście, przejścia, wyjście (7) — **bez nich żadna runda się nie zagra**:

- [ ] `ENT` Wejście — P#1 przed P#2 przez płaszczyznę Sideline, przeciwnie do wskazówek zegara w pierwszy Snake · start → Snake
- [ ] `T-HD-SV` Przejście HD Snake → Vertical — cały czas HD, przez Centreline i Start Sideline · po S-1 / S-5
- [ ] `T-HU-SV` Przejście HU Snake → Vertical — HU przez Centreline; na Sideline do HD nogami przez back-down · po S-3
- [ ] `T-M-HD` Przejście Mixer → HD — bottom loop przez Sideline do HD, inface carve przez Sideline i Centreline; zgodnie z ruchem wskazówek (widok z góry) · Mixer → HD Snake / wyjście HD
- [ ] `T-M-HU` Przejście Mixer → HU — głową przez belly-down do HU, tyłem przez Sideline i Centreline; zgodnie z ruchem wskazówek · Mixer → HU Snake / wyjście HU
- [ ] `EXIT-HD` Wyjście HD — HD inface carve w prawo przez Start Sideline, wyjście dalszą stroną · HD → koniec
- [ ] `EXIT-HU` Wyjście HU — HU inface carve w lewo przez Start Sideline · HU → koniec

Przejścia zmieniające szyk (`T-HD-SV`, `T-HU-SV`, `T-M-HD`, `T-M-HU`) mają **osobny Tor dla
każdego flyera** — P#2 dogania albo zostaje w tyle (katalog §3).

Snakes (3):

- [ ] `S-1` Head-down Inface Snake — HD → HD · 1 wspólny tor + dt
- [ ] `S-3` Head-up Inface Snake — HU → HU · 1 wspólny tor + dt
- [ ] `S-5` Head-down Mixed Snake — HD → (HU) → HD · 1 wspólny tor + dt

Verticals (4) — każdy zaczyna i kończy HD; **2 orbity (4× Sideline) w jednym Torze**:

- [ ] `V-1` Back Layout — para: 1–2 tory (potrzebna Pozycja Back Layout)
- [ ] `V-3` Classic — para jak V-1
- [ ] `V-5` Head-up 360° — para jak V-1
- [ ] `V-7` Bottom Loop — para

Mixers (4) — 2 tory w przeciwne strony:

- [ ] `M-1` Head-down Inface Circles — HD
- [ ] `M-2` Head-up Inface Circles — HU (½ back loop na start)
- [ ] `M-6` Head-up Shuffler — HU (½ back loop na start)
- [ ] `M-9` Head-up Inface Shuffler — HU (½ back loop na start)

## Paczka 2 — reszta puli Open D2W (2 flyerów) · 12 Figur

Po niej: pełna Pula „D2W & D4W” w 2-way (6 × 8 × 9 = 432 trójki). Przejścia z paczki 1
obsługują też nowe Snake'i: `T-HD-SV` po S-2, `T-HU-SV` po S-4 i S-6.

- [ ] `S-2` Head-down Switching Snake — HD → HD · 1 wspólny tor + dt
- [ ] `S-4` Head-up Switching Snake — HU → HU · 1 wspólny tor + dt
- [ ] `S-6` Head-up Mixed Snake — HU → (HD) → HU · 1 wspólny tor + dt
- [ ] `V-2` Butterfly — 2 tory (krzyżują się), P#1 przed P#2
- [ ] `V-4` Head-down 360° — para jak V-1
- [ ] `V-6` Crossing Classic — 2 tory (krzyżują się)
- [ ] `V-8` Crossing Layout — 2 tory (krzyżują się)
- [ ] `M-3` Mixed Circles — HD ↔ HU
- [ ] `M-4` Reverse Mixed Circles — HD ↔ HU
- [ ] `M-5` Head-down Shuffler — HD, inface/outface
- [ ] `M-7` Mixed Shuffler — HD ↔ HU
- [ ] `M-8` Head-down Inface Shuffler — HD

## Paczka 3 — D4W (4 flyerów) · 30 Figur

Te same kody w wariancie 4. Snake'i są tanie: ten sam Tor, „Za liderem” z czterema
opóźnieniami. Verticale i Mixery: druga para + dt (katalog §3, kolumna „Tory”). Kolejność jak
wyżej — najpierw Intermediate, potem reszta.

Intermediate D4W (18):

- [ ] `ENT` · `T-HD-SV` · `T-HU-SV` · `T-M-HD` · `T-M-HU` · `EXIT-HD` · `EXIT-HU`
- [ ] `S-1` · `S-3` · `S-5`
- [ ] `V-1` · `V-3` · `V-5` · `V-7`
- [ ] `M-1` · `M-2` · `M-6` · `M-9`

Reszta Open D4W (12):

- [ ] `S-2` · `S-4` · `S-6`
- [ ] `V-2` · `V-4` · `V-6` · `V-8`
- [ ] `M-3` · `M-4` · `M-5` · `M-7` · `M-8`

## Poza Etapem C (na razie)

- **Solo Speed** (S-7, S-8, warianty „1”, Mixer 1/2, przejścia Solo) — generator ich nie
  obsługuje (etap B, D1); katalog §3 „Solo Speed”.
- **Figury treningowe IBA** (grupa `skill`) — katalog §5, osobna sesja.

## Podsumowanie

| paczka | flyerzy | Figur | po niej działa |
|---|---|---|---|
| 0 — Pozycje | — | 5 pozycji listy | poprawne sylwetki w Figurach |
| 1 — Intermediate | 2 | 18 | Pula Intermediate, 2-way |
| 2 — Open (reszta) | 2 | 12 | Pula Open, 2-way |
| 3 — D4W | 4 | 30 | obie Pule, 4-way |
| **razem** | | **60** | |
