# tunnel.lab / Chamber

Wizualizacja 3D komory tunelu aerodynamicznego i pozycji lotu. Track A projektu
tunnel.lab — narzędzie na briefing, do publicznego podglądu kombinacji dynamic
i pod voiceover na social.

## Uruchomienie

```bash
npm install
npm run dev       # http://localhost:5174 (host: true — działa też z telefonu w tej samej sieci)
npm run verify    # kontrola pozycji bez przeglądarki
npm run build
```

## Jak to jest zbudowane

**Render leci w przeglądarce, real-time.** Nie pre-renderowane wideo — bo trzeba
móc obracać scenę, przybliżać i wyłączać szybę, żeby obejrzeć flyera z każdej
strony. Z nagrania interaktywności nie da się odzyskać, w drugą stronę tak
(klatki ze sceny można zrzucić do wideo później).

**Pozycje to dane, nie zapieczone animacje.** Poza = zestaw kątów stawów w
`src/poses/`. Dopisanie pozycji nie wymaga Blendera ani re-eksportu — to nowy
plik z liczbami. Poprawka "łokcie za nisko" to zmiana jednej liczby.

**Rig jest opisany w pozycji stojącej**, a orientacja ciała względem osi tunelu
to osobne pole `body.pitch`:

```
  0   head-up (sit)        90   belly
180   head-down           -90   back
```

Dzięki temu Neutral Belly i Neutral Back to ta sama praca stawów przy dwóch
orientacjach, a nie dwie osobne animacje. Jeden rig obsługuje wszystkie cztery
bazowe orientacje z taksonomii IBA.

## Wymiary

Komora **4,2 m średnicy x 12 m wysokości**, skala 1:1, metry
(`src/scene/dimensions.js`). Odniesienie: FlySpot Warszawa. 14 stóp (4,26 m) to
światowy standard zawodniczy, więc FlySpot jest na standardzie.

## Model postaci

`public/models/xbot.glb` to **Mixamo X Bot** — atletyczny mannequin bez twarzy,
pobrany z repo three.js
([bezpośredni link](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Xbot.glb),
bez logowania). Ma pełny szkielet Mixamo (`mixamorig:*`) i mierzy 1,777 j., czyli
jest już w metrach. Kask dokładamy osobno do kości głowy.

Licencja Mixamo: darmowe komercyjnie w gotowym produkcie, zakaz odsprzedaży
surowych plików jako paczki assetów. Web app to normalne użycie.

Alternatywa, gdyby X Bot był za bardzo "mannequinowy": `Soldier.glb` z tego
samego repo (Vanguard — atletyczny mężczyzna z wizjerem, ten sam szkielet, więc
podmiana to jedna linijka w `Flyer.jsx`). Wygląda bardziej sci-fi.

### Jak poza trafia na model

Mixamo stoi w T-pozie, a nasz schemat opisuje kąty względem "ręce wzdłuż ciała".
Zgadywanie osi lokalnych kości kończy się połamaną postacią, więc `retarget.js`
nie ustawia kątów — liczy, **w którą stronę ma celować każdy segment**, i obraca
kość tak, żeby jej dziecko wskazywało ten kierunek. Odporne na konwencje osi.
`npm run verify` sprawdza to na prawdziwym szkielecie: obecnie 0,00 st. błędu.

Twist wokół własnej osi kości zostaje nieokreślony (bierzemy obrót minimalny).
Dla pozycji ciała bez znaczenia, dla obrotu dłoni miałoby.

## Układanie i zapisywanie pozycji

Kąty w plikach pozycji to wartości startowe. Poprawne ustawienie zna instruktor, nie kod —
więc pozycję układa się **suwakami na żywo**, na modelu, a nie dyktując liczby.

Ułożoną pozycję nazywasz i zapisujesz. Zapis idzie do `localStorage`, żeby przetrwał
odświeżenie, ale to brudnopis. **„Eksportuj plik"** daje gotową treść do wklejenia
w `poses/<kategoria>/` — dopiero tam pozycja staje się trwała i wersjonowana.

## Dwie warstwy ruchu

Rozdzielone celowo, bo to dwie różne rzeczy:

- **Przemieszczanie** (`travel.js`) — flyer realnie leci: przód/tył, side slide, góra/dół.
  Pochylenie jest proporcjonalne do prędkości, nie do wychylenia, więc kładzie się
  najmocniej w połowie przelotu i prostuje na końcach.
- **Drgania w wietrze** (`windIdle.js`) — mikrokorekty ciała, „on żyje". Domyślnie **0**:
  przy strojeniu kątów drgania tylko przeszkadzają.

## Struktura

```
src/
  scene/
    dimensions.js     wymiary komory — jedyne źródło prawdy
    segments.js       długości segmentów ciała
    rig.js            szkielet referencyjny z kątów pozy (czysty three)
    retarget.js       przeniesienie pozy na kości Mixamo
    travel.js         przelot po komorze
    windIdle.js       drgania w wietrze
    Chamber.jsx       szyba, pierścienie, słupki, siatka podłogi, drzwi
    Flyer.jsx         model z Mixamo + kask
    FlyerProxy.jsx    schematyczna sylwetka (fallback Suspense i tryb "Schemat")
    CameraRig.jsx     orbita + kanoniczne ujęcia (przód/bok/góra)
    Scene.jsx         kompozycja i światło
  poses/
    schema.js         definePose / resolvePose — schemat rekordu pozy
    tunable.js        parametry wystawione na suwaki
    store.js          zapis nazwanych pozycji + eksport do pliku
    belly/ sit/       katalog pozycji
  ui/
    ControlPanel.jsx  panel: pozycja, widok, przemieszczanie, zapis, cue'y
    PoseTuner.jsx     suwaki strojenia
scripts/
  verify-poses.mjs    kontrola pozycji + retargetu
  glb-skeleton.mjs    czyta hierarchię kości z GLB bez przeglądarki
```

`rig.js` jest wspólnym źródłem prawdy: ten sam szkielet czyta weryfikator i
retarget, więc model, proteza i kontrola nie mogą się rozjechać.

## Stan i co dalej

Zrobione: komora o poprawnych proporcjach, kamera z presetami, przełącznik
obudowy, schemat pozycji, model z Mixamo z retargetem, dwie pozycje
referencyjne, przelot i drgania, strojenie suwakami z zapisem i eksportem.

W robocie: pełna kontrola nad ułożeniem ciała — wszystkie kości zamiast
dziesięciu, każdy staw jako pełny obrót (ze skrętem), strony osobno, chwytanie
kończyny w scenie.

Dalej: komplet 6 pozycji belly (Milestone 1), przejścia i ruch po torze, linie
Dynamic, 2-way, eksport wideo.

Otwarte tematy designu (Q27-Q29 w vaulcie): styl graficzny tunelu, poziom
stylizacji postaci, tryby kamery.
