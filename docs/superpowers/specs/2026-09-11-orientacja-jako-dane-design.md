# Orientacja ciała jako dane toru

Data: 2026-09-11 · gałąź wyjściowa: `dziedziczenie-pozycji` @ `9b4a0ba`

## Problem

Orientacja flyera jest dziś **liczona przy renderowaniu** z reguł `facing`
(`tangent`, `inface`, `outface`, `fixed`), a nie zapisana w torze. Skutkiem są trzy
usterki zmierzone 2026-09-11, wszystkie tej samej klasy:

| objaw | pomiar | stan |
|---|---|---|
| Eagle przewraca sylwetkę o pół obrotu w punkcie zwrotnym | 2 kursy zamiast 12, skok 180,0° | naprawione ramą toru (`2085ecf`) |
| Wstawienie wzorca o innym trybie zwrotu niż tor gospodarza | skok do 178,9° na złączeniu | **otwarte** |
| Eagle ze stemplowanym obrotem ciała | 660° zamiast 360° na pętli | **otwarte**, `stash@{0}` |

Naprawianie ich osobno jest pracą do wyrzucenia, bo wszystkie biorą się z tego, że
orientacja jest emergentna i niewidoczna. Nie da się jej zobaczyć w suwakach,
poprawić na jednej klatce ani cofnąć Ctrl+Z.

Drugi, ważniejszy powód jest domenowy. Carving to przelot po okręgu **głową do
środka**, czyli obrót ciała o 360° rozłożony po klatkach. Eagle to te same 360°,
tylko w innej osi. W danych nie widać ani jednego, ani drugiego — a instruktor
uczy właśnie tego.

## Układ odniesienia

Dwa poziomy, rozdzielone już dziś w kodzie, ale nigdzie nienazwane.

**Stawy — względem ciała.** Miednica, kręgosłup, barki, łokcie, kolana; każdy
względem swojego rodzica w łańcuchu (`src/poses/joints.js`). Obrót całego flyera
nie zmienia żadnej z tych liczb. To jest kształt ciała.

**Orientacja ciała — względem TUNELU.** Oś Y to oś przepływu, `y = 0` to siatka
(`src/scene/dimensions.js:8`). Poziomym odniesieniem jest linia środkowa komory,
`COMPETITION.centrelineAngle`. Pion jest zawsze pionem — orientacja nie zależy od
niczego w ciele.

**Środkiem obrotu jest miednica** i tak już jest: `pelvis` ma
`parent: null, offset: [0, 0, 0]` (`src/poses/joints.js:159`), a kwaternion
orientacji siedzi na korzeniu rigu, czyli dokładnie w niej.

Trzeciego poziomu nie ma i nie jest potrzebny.

### Dwa sposoby obracania ciałem, każdy we własnym miejscu

To rozróżnienie jest sednem całej zmiany i musi być widoczne także w panelu.

| co | gdzie mieszka | względem czego | przykład |
|---|---|---|---|
| `body.pitch/yaw/roll` | **klatka toru** (nowe) | tunelu | „lecę na plecach, głową pod wiatr" |
| `joints.pelvis.tilt/roll/turn` | pozycja (bez zmian) | samego ciała | „miednica podkręcona względem tułowia" |
| pozostałe stawy | pozycja (bez zmian) | rodzica w łańcuchu | łokieć, kolano, bark |

Obrócenie flyera w tunelu nie zmienia ani jednej liczby w drugim i trzecim wierszu.
Podkręcenie miednicy nie zmienia tego, w którą stronę flyer leci.

Dziś panel trzyma jedno i drugie w tej samej sekcji „Ciało"
(`src/poses/tunable.js:71`: `['Ciało', ['body', 'pelvis']]`), co je zlewa
i jest źródłem nieporozumienia. Po zmianie muszą to być **dwie osobne sekcje**:
orientacja w tunelu należy do klatki toru, miednica do pozycji — inne miejsce
w danych, inne miejsce na ekranie.

## Model danych

### Klatka toru niesie orientację

```json
{ "t": 1.5, "at": { "x": 0.8, "y": 2.1, "z": 0 },
  "body": { "pitch": 90, "yaw": -30, "roll": 0 } }
```

`body` to kąty **względem tunelu**, w stopniach, wszystkie trzy w zakresie ±180.

**Dziedziczenie jak przy `poseId`.** Klatka bez `body` bierze orientację
z poprzedniej; w danych zostają punkty zmiany. To ten sam mechanizm, który wszedł
w `15bbc1f`, i ta sama funkcja go obsłuży.

**`key.body` jest osobne od `key.tune`.** `tune` zostaje tym, czym jest — nadpisaniem
stawów względem pozycji. Orientacja nie jest nadpisaniem pozycji, tylko własnością
toru, więc ma własne pole.

### Pozycja przestaje decydować o orientacji

Ustalone: orientacja należy do toru, pozycja to sam kształt ciała. `Pose.data.body`
zostaje w tej iteracji **nietknięte** i przestaje być ŹRÓDŁEM PRAWDY o orientacji.
Kolejność rozstrzygania, od najmocniejszej: własne `body` klatki, potem odziedziczone
z wcześniejszej klatki, a `body` pozycji dopiero wtedy, gdy w całym torze nie ma
ani jednego punktu zmiany — czyli jako wartość startowa dla toru, którego nikt
jeszcze nie zorientował. Po migracji taki tor nie istnieje: każdy ma stempel na
pierwszej klatce, dokładnie tak jak przy `poseId` (`6eb53ca`).

To jest stan przejściowy i jest w nim zdublowana informacja. Usunięcie `body`
z pozycji oraz zlanie `belly/back/sit/head-down-neutral` w jedną pozycję neutralną
to **osobny plan** — dotyka schematu pozycji, formularza zapisu, `category`
i `windIdle`, i nie jest potrzebne, żeby ta zmiana zadziałała.

### `facing` przestaje być regułą renderowania

`tangent`, `inface`, `outface` stają się **narzędziami autorskimi**. Przycisk „do
środka" liczy kąty i **wpisuje** je w klatki w zaznaczonym zakresie. Raz, w chwili
kliknięcia. Potem to zwykłe liczby.

Rozkład dla okręgu głową do środka: `yaw` rośnie proporcjonalnie do przebytej
części toru, więc pełne okrążenie to pełne 360°. Dla orbity pionowej to samo
w `pitch`. Generator wzorca robi to samo, co przycisk.

**Przesunięcie klatki NIE przelicza kątów.** Wpisana orientacja jest twardą daną,
jak położenie. Chcesz z powrotem do środka — klikasz „do środka" jeszcze raz.

Pola `key.facing` i `clip.facing` znikają razem z regułami, które je czytały:
`resolveHeading`, `headingFor`, `radiusForFacing` w roli renderującej oraz rama
toru z `2085ecf`.

### Schemat JSON i walidacja

To jest warunek konieczny, bez którego nie da się zapisać ani jednej klatki.

`schema/clip.schema.json` ma `additionalProperties: false` na poziomie klatki
(`:62`), więc nieznane pole `body` zostanie **odrzucone** — i przez `defineClip`
po stronie klienta, i przez `validate_clip` po stronie serwera
(`server/library/validate.py`, wołane z modelu i z serializera). Nowe pole musi więc
wejść do schematu ZANIM cokolwiek zacznie je zapisywać.

Schemat jest generowany, nie pisany ręcznie: `scripts/gen-schema.mjs:109-138`
buduje kształt klatki, a `npm run schema` odtwarza pliki w `schema/`. Zmiana idzie
do generatora; wygenerowane pliki są wynikiem.

Kolejność w planie wynika z tego wprost: najpierw generator i schemat, potem zapis,
potem migracja. Odwrotna kolejność daje 400 z serwera na każdym zapisie.

Usunięcie `facing` z klatki i z toru to też zmiana schematu i idzie tą samą drogą —
ale dopiero po migracji, bo migracja musi jeszcze umieć te pola przeczytać.

## Migracja

Zapisane tory renderują się dziś z reguł, więc samo usunięcie reguł zmieniłoby ich
wygląd. Migracja **wypala** obecny wygląd w kąty: dla każdej klatki liczy orientację
tak, jak liczy ją dziś `sampleClip`, i zapisuje wynik w `key.body`. Potem usuwa
`facing` z toru i z klatek.

W bazie jest jeden tor (`farword-backword`, `facing: fixed`, 12 klatek), więc koszt
jest znikomy, ale migracja musi być napisana ogólnie — na produkcji będzie ich więcej.

Kontrola poprawności jest mierzalna i musi znaleźć się w testach: próbka toru przed
migracją i po niej ma dawać **tę samą orientację** w tych samych chwilach, z
tolerancją poniżej progu widoczności.

## Weryfikacja

Reguły idą do `scripts/verify-poses.mjs`, obok istniejących. Wymagania, każde
z kontrolą negatywną, bo trzy razy dziś okazało się, że reguła bez niej przechodzi
także wtedy, gdy nie mierzy niczego:

1. **Carving głową do środka** — oś ciała celuje w oś tunelu na każdej klatce,
   a pełne okrążenie to pełne 360° obrotu. Kontrola: figura bez rozłożenia kątów
   tego nie spełnia.
2. **Orbita pionowa** — 360° w pionie, start i koniec na brzuchu, szczyt head-down.
3. **Ciągłość** — największy skok orientacji na dowolnym z wzorców poniżej progu
   widoczności. Kontrola: tor z celowo przestawioną jedną klatką musi być złapany.
4. **Mieszanie wzorców** — wzorzec wstawiony w tor zbudowany innym wzorcem nie daje
   skoku na złączeniu. To jest ta usterka, która dziś zostaje otwarta.
5. **Migracja** — tor przed i po daje tę samą orientację w tych samych chwilach.

Bramki bez zmian: `python manage.py test`, `npm run test:front`, `npm run verify`,
`npm run build`.

## Poza zakresem

- Zlanie czterech neutralnych w jedną pozycję i usunięcie `body` z pozycji — osobny plan.
- `category` jako cecha pozycji — traci sens razem z powyższym, idzie tam samo.
- Kolekcje torów, składanie torów, generatory poza carvingiem i orbitą pionową.
- Zmiana zapisu na kwaternion. Trzy kąty zostają, bo mają być czytelne i edytowalne;
  osobliwość Eulera przy `yaw = ±90` dotyczy wyłącznie edycji w tym jednym ustawieniu,
  a przechowywanie i mieszanie między klatkami i tak idzie kwaternionami.

## Ryzyko

Zmiana dotyka `src/anim/clip.js` — pliku, w którym siedzi logika kwaternionowa
przejścia belly↔back, z udokumentowanym zmierzonym skokiem 179,3°, i w którym
dzisiejsze dwie próby poprawki okazały się błędne. Plan musi iść małymi krokami
z regułą przed każdą zmianą, a nie jedną przebudową.
