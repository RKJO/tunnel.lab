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

## Struktura

```
src/
  scene/
    dimensions.js     wymiary komory — jedyne źródło prawdy
    segments.js       długości segmentów ciała (dzielone z weryfikatorem)
    Chamber.jsx       szyba, pierścienie, słupki, siatka podłogi, drzwi
    FlyerProxy.jsx    schematyczna sylwetka sterowana kątami stawów
    CameraRig.jsx     orbita + kanoniczne ujęcia (przód/bok/góra)
    Scene.jsx         kompozycja i światło
  poses/
    schema.js         definePose / resolvePose — schemat rekordu pozy
    belly/ sit/       katalog pozycji
  ui/ControlPanel.jsx panel: pozycja, widok, przełącznik obudowy, cue'y
scripts/verify-poses.mjs
```

## Stan i co dalej

Zrobione: komora o poprawnych proporcjach, kamera z presetami, przełącznik
obudowy, schemat pozycji, dwie pozycje referencyjne.

`FlyerProxy` jest protezą — schematyczne kapsuły zamiast człowieka. Następny
krok to model z Mixamo (atletyczny mężczyzna) plus kask, wczytany jako `.glb` do
`public/models/`. Interfejs (`pose` jako prop) i hierarchia stawów zostają, więc
podmiana modelu nie dotyka systemu pozycji.

Potem: komplet 6 pozycji belly (Milestone 1), przejścia i ruch po torze, linie
Dynamic, 2-way, eksport wideo.

Otwarte tematy designu (Q27-Q29 w vaulcie): styl graficzny tunelu, poziom
stylizacji postaci, tryby kamery.
