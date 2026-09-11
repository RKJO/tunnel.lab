# Kurs na torze, ułożenie w pozycji

Data: 2026-09-11 · gałąź: `dziedziczenie-pozycji` @ `a2912fc`
Poprzedza: `2026-09-11-orientacja-jako-dane-design.md` (ten spec zmienia jego model)

## Problem

Po wdrożeniu „orientacji jako danej toru" ten sam sztywny obrót całej sylwetki
wokół miednicy siedzi w **trzech** miejscach:

| miejsce | układ | mieszanie wzdłuż toru | kto je widzi |
|---|---|---|---|
| `body` na klatce toru (pitch/yaw/roll) | tunel | slerp | rysowanie; zacisk bierze tylko `yaw` |
| kąty miednicy (sekcja „Ciało" w strojeniu) | względem siebie | liniowo, kąt po kącie | rysowanie, zasięg dla zacisku |
| `body` pozycji (belly 90, back -90…) | ułożenie pozycji | przez uzupełnianie brakujących osi | rysowanie, zasięg dla zacisku, wypalanie |

Miednica jest korzeniem rigu (`joints.js:159`, `parent: null`, przesunięcie zero),
a obrót rodzica przechodzi na wszystkie dzieci (`rig.js:113-125`). Każdy jej kąt
to więc obrót CAŁEJ sylwetki. Złożenie obrotów wokół tego samego punktu to jeden
obrót, więc ten sam wygląd ma nieskończenie wiele zapisów. Skutki:

- suwaki nie mówią jednoznacznie, jak flyer leży;
- zacisk komory pomija pitch i roll klatki;
- dwa różne mieszania nałożone na siebie rozjeżdżają się w środku przęsła.

## Decyzja

**Tor niesie kurs, pozycja niesie ułożenie.**

- **Kurs** — w którą stronę flyer patrzy w tunelu — jest jedyną rzeczą, która
  zależy od toru. Carving obraca go po okręgu, Turn w miejscu; Eagle i linie go
  nie ruszają. Żaden wzorzec nie potrzebuje pitchu ani rolla zmiennego wzdłuż toru.
- **Ułożenie** — belly, back, sit, head-down — to z definicji pozycja. Tak jest
  zorganizowany katalog (kategorie) i tak mówi o tym instruktor.

Odrzucone:
- *wszystko na klatce* (kierunek poprzedniego speca): wymaga zlania pozycji
  w jeden kształt i przebudowy zacisku, a daje swobodę, której żaden wzorzec nie
  potrzebuje;
- *zostawić oba*: redundancja zostaje, wygląd dalej ma wiele zapisów.

## Model danych

**Klatka toru:** `heading` (stopnie, obrót wokół pionowej osi tunelu). Pole jest
w schemacie od początku i w trybie `fixed` znaczyło dokładnie to. Dziedziczy się
jak `poseId`: klatka bez `heading` bierze wartość z wcześniejszej, przed pierwszą
wartością obowiązuje 0. `body` na klatce wypada ze schematu.

**Pozycja:** `body` (pitch/yaw/roll) to sekcja „Ciało" w strojeniu, ±180.
Poprawka ułożenia na jednej klatce idzie przez istniejące `tune` klatki.

**Miednica:** znika z panelu strojenia i z uchwytów w scenie. Grupa w
`JOINT_GROUPS` zostaje, żeby stare dane przechodziły walidację; nic jej nie
ustawia. Żadna zapisana pozycja ani tor jej nie używa (sprawdzone w bazie).

**Złożenie przy rysowaniu:** `świat = Ry(heading) · Euler_XYZ(body pozycji)`.
To wzór starego trybu `fixed`. Kolejność `XYZ` dla `body` pozycji jest wymagana —
tak samo składa go `rig.js` i zasięg dla zacisku. `YXZ` z poprzedniego speca
dotyczył kąta na klatce i znika razem z nim.

Przęsło z dwiema różnymi pozycjami rozdziela przejazd toru od przejścia pozycji
(`poseTurn`) — to zostaje, daje beczkę belly→back zamiast przejścia przez sit.

## Kto wpisuje kurs

| źródło | co wpisuje |
|---|---|
| carving | `heading` na każdej klatce, głową do osi albo do ściany |
| Eagle / Reverse Eagle | `heading` = kurs płaszczyzny pętli (Centreline), raz, na pierwszej klatce |
| Turn | `heading` co krok |
| linie | nic |
| przyciski „Głową do osi / do ściany / Wzdłuż toru" | to samo co carving, przez `editClip` (Ctrl+Z) |

**Kurs zależy od przodu pozycji.** Back ma przód odwrócony o 180° względem belly
(`frontAngle`). `aimAtAxis` i `alongPath` biorą rezolwer pozycji i liczą
`heading = kierunek celu − frontAngle(pozycja klatki)` — arytmetyka starego
`headingTo`, wykonana raz, w chwili użycia.

**Nadanie pozycji na klatce** (`setKeyPoseTurned`) dopisuje `frontA − frontB` do
`heading` na klatkach dziedziczących tę pozycję (do następnego punktu zmiany
pozycji). Klatka za zasięgiem, jeśli dziedziczyła kurs, dostaje go wpisany wprost.
Bez tego zamiana belly→back odwróciłaby głowę do ściany.

Znikają: `bodyAt` (zastępuje go `headingAt`), `quatFromBody` na klatce,
stemplowanie `body` przy zapisie, suwaki pitch/roll przy klatce.

## Stare tory

**Stary tor** = `facing` równe `inface`, `outface` albo `tangent` na torze lub na
dowolnej klatce. Tor `fixed` jest już w nowym kształcie — jedyny tor w bazie
(`farword-backword`: `fixed`, bez `heading`) nie wymaga niczego.

**Wypalanie** (`bakeOrientation`, wołane w `loadTrack`):
- każda klatka dostaje `heading` z `headingFor`; z klatek znika `facing`, tor
  dostaje `facing: 'fixed'` — drugie wczytanie nie ma czego wypalać;
- `inface`/`outface`: wynik dokładny, na klatkach i między nimi (stary kurs też
  szedł liniowo);
- `tangent` na torze poziomym: dokładny na klatkach (0,05° — kurs z cięciwy
  zamiast z ramy toru). Na pętli pionowej ginie pitch, który dokładała rama toru,
  a kurs z reguły odwraca się o 180° w punktach zwrotnych — to ta sama usterka,
  którą rama naprawiała. W bazie takiego toru nie ma (jedyny jest `fixed`),
  więc wypalanie tego nie łagodzi; nowy Eagle takich danych nie tworzy;
- asekuracja: klatka z `body` z tej gałęzi (np. w awaryjnej kopii zapisu
  w przeglądarce) dostaje `heading = body.yaw`, a `body` jest usuwane.

**Nowe tory nigdy nie niosą reguły.** Inaczej po zapisie i wczytaniu byłyby wzięte
za stare i wypalone od nowa, a przeliczony kurs nadpisałby ręczne poprawki:
- `emptyClip` dostaje `facing: 'fixed'` (dziś `tangent`);
- we wzorcach `facing` jest wyłącznie parametrem rozmiaru (`radiusForFacing`)
  i nie trafia do toru;
- `insertPattern` przestaje kopiować tryb wzorca na wstawione klatki.

**Schemat:** `body` wypada z klatki; `heading` zostaje; `facing` zostaje wyłącznie
jako wejście starego toru. `clip.PRZED.mjs` zostaje wzorcem do pomiaru wypalania.

## Panel

- Przy klatce toru: suwak „Kurs klatki N" (±180, dopisek „jak poprzednia", gdy
  odziedziczony) i trzy przyciski rozkładu kursu.
- Strojenie pozycji: sekcja „Ciało" wraca jako pierwsza, z suwakami `body`
  pozycji (±180), zapis do `tune` klatki jak reszta strojenia.
- Miednica: brak sekcji, brak uchwytu w scenie.

## Testy

Każda reguła w `scripts/verify-poses.mjs` z kontrolą negatywną i sprawdzeniem
mutacją.

| reguła | kontrola negatywna |
|---|---|
| `headingAt` dziedziczy w przód | nie sięga wstecz |
| „Głową do osi" celuje głową w oś we wszystkich czterech kategoriach | kurs bez `frontAngle` chybia przy back |
| back położony na carvingu leży twarzą do góry i patrzy w oś | sama podmiana pozycji patrzy w ścianę |
| obrót przy nadaniu pozycji kończy się na następnej zmianie pozycji | — (sprawdzone mutacją przypięcia) |
| `emptyClip`, każdy wzorzec i `insertPattern` nie niosą reguły | stary tor z `inface` jest rozpoznany jako stary |
| wypalony kurs zgodny z `clip.PRZED.mjs` na klatkach i między nimi | wypalanie jest idempotentne |
| `body.yaw` z tej gałęzi przechodzi w `heading` | — |
| Eagle leci całą pętlę w tej samej pozycji | carving na pół okrążenia obraca się o pół obrotu |
| miednicy nie ma w strojeniu ani w uchwytach; „Ciało" ma ±180 | — |
| zacisk komory liczy się z `heading`, zgodnie ze starym kodem | obrót naprawdę zmienia zacisk |

Poza weryfikatorem: `farword-backword` po zmianie ma 0° rozjazdu względem stanu
sprzed gałęzi (skrypt porównujący z `clip.PRZED.mjs` i pozycjami z bazy).

Bramki: `cd server && .venv/bin/python manage.py test`, `npm run test:front`,
`npm run verify`, `npm run build`. Wygląd w przeglądarce sprawdza użytkownik —
Chromium nie startuje w tym środowisku.

## Czego ten spec nie robi

- Nie zlewa belly/back/sit/head-down w jeden kształt — przy tym modelu nie ma po co.
- Nie usuwa `facing` ze schematu — zostaje wejściem starego toru.
- Nie rusza przebicia szyby przez zacisk kierunkowy (34,6 mm przy powiększonym
  carvingu, identycznie w starym kodzie) — osobna usterka.
- Nie dodaje zaznaczania zakresu klatek — przyciski działają na całym torze.
