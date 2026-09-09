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

Komora **4,267 m średnicy x 12 m wysokości**, skala 1:1, metry
(`src/scene/dimensions.js`). Odniesienie: FlySpot Warszawa — 14 stóp, czyli
światowy standard zawodniczy. Reguła FAI 4.2.1 wymaga minimum 4,25 m, więc
FlySpot jest na standardzie z zapasem 1,7 cm. (Wcześniej stało tu 4,2 m, czyli
o 5 cm poniżej minimum.)

Drzwi siedzą na środku panelu szyby, pomiędzy słupkami. Ich kąt wyznacza też,
która linia sędziowska jest startowa — reguła FAI 2.5 mówi „clockwise from the
doorway".

**Odniesienia zawodowe** (`COMPETITION` w `dimensions.js`, przełącznik w panelu):
dwie Sidelines, Centreline i dwa Ringi 2 m nad siatką, wg reguł FAI 2.5-2.7.
Figury Dynamic są definiowane względem nich: Snake przecina Sideline sześć razy
i Centreline trzy, Vertical to dwie orbity wokół Ringu.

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

Mixamo stoi w T-pozie, a nasz schemat opisuje kąty względem „ręce wzdłuż ciała". Do tego
konwencje osi lokalnych różnią się między kośćmi, więc ustawianie kątów wprost na kościach
kończy się połamaną postacią. `retarget.js` robi to w dwóch krokach:

1. **Poza zerowa** — mierzy na modelu, w którą stronę celuje każda kość w spoczynku,
   i liczy obrót sprowadzający ją tam, gdzie nasz rig ma ją przy wszystkich kątach na
   zerze. To poprawka T-poza → na baczność, wyliczona z modelu, nie wpisana z palca.
2. **Obrót stawu** — docelowy obrót kości to `q_staw · q_zero` w przestrzeni modelu,
   a lokalny `q_rodzic⁻¹ · q_cel`.

Dzięki temu nadal nie zgadujemy konwencji osi, a w odróżnieniu od poprzedniej wersji
(celowanie kością w kierunek) mamy kontrolę nad skrętem kończyny.

Sterowanych jest **20 z 27 istotnych kości** — reszta to końcówki, które tylko dziedziczą:
oczy, czubek głowy i palce stóp. Palce dłoni (40 kości) są świadomie poza zakresem.

`npm run verify` sprawdza to na prawdziwym szkielecie z GLB: obecnie 0,000 st. błędu.

## Układanie i zapisywanie pozycji

Kąty w plikach pozycji to wartości startowe. Poprawne ustawienie zna instruktor, nie kod —
więc pozycję układa się **na modelu**, a nie dyktując liczby. Dwa sposoby, jedna wartość
pod spodem:

- **Chwytanie** — czerwony punkt na końcu każdej kończyny. Łapiesz łokieć, żeby ustawić
  ramię; dłoń, żeby ustawić przedramię. Przeciąganie rzutuje kursor na sferę wokół stawu,
  a solver (`aim.js`) zamienia kierunek z powrotem na kąty.

  Punkty siedzą na **kościach modelu**, nie na rigu referencyjnym: rig mówi, co znaczy
  „łokieć 90 stopni", ale to model ma proporcje, które widać na ekranie, i one się różnią
  (tors o 6,8 cm krótszy, podudzie o 3,1 cm dłuższe). Uchwyt liczony z rigu odjeżdżał od
  stawu o 7-13 cm, a dłoń modelu w ogóle nie szła za uchwytem nadgarstka — bo staw końcowy
  zostaje w retargecie z obrotem spoczynkowym modelu, o 90 st. innym niż w rigu.
- **Suwaki** — 27 kontrolek w czterech grupach, z polem liczbowym (strzałki ±1°,
  Alt+strzałka ±0,1°).

**Blokada symetrii** jest domyślnie włączona: jeden suwak rusza obiema kończynami
lustrzanie. Po rozpięciu stron dostajesz osobno lewą i prawą — i dopiero to pozwala
ułożyć turn albo side slide.

Ułożoną pozycję nazywasz i zapisujesz. Zapis idzie do `localStorage`, żeby przetrwał
odświeżenie, ale to brudnopis. **„Eksportuj plik"** daje gotową treść do wklejenia
w `poses/<kategoria>/` — dopiero tam pozycja staje się trwała i wersjonowana.

## Staw ma trzy kąty, nie dwa

Dwa kąty opisują kierunek, w którym celuje kończyna — a to 2 z 3 stopni swobody. Brakuje
skrętu wokół własnej osi, czyli tego, w którą stronę patrzy kolano i łokieć.

Bez trzeciego kąta pozostałe dwa musiały robić jego robotę i traciły dźwignię
w niektórych ustawieniach. Konkretnie: suwak „Ramiona w przód" przy rozłożonych ramionach
(abduct 88°) przesuwał ramię o **4° na całym swoim zakresie**, a przy 90° o **0°** —
gimbal lock dokładnie tam, gdzie żyją pozycje lotu. Po zmianie odpowiednio 176° i 180°.

Każdy staw kulisty ma teraz pełny obrót, zawiasowy (łokieć, kolano) jeden kąt. Kolejność
składania jest opisana w `poses/joints.js` i dobrana tak, żeby osobliwości wypadały poza
pozycjami lotu. To nadal zapis Eulera, więc osobliwości istnieją — pilnuje ich test
dźwigni.

Praktyczny skutek dla dwóch suwaków, o który warto wiedzieć: przy nogach w dół (belly,
back, head-down) kolana rozstawia **Rozstaw nóg**, a przy nogach wyprowadzonych w przód
(sit) robi to **Nogi: skręt**. Podpowiedź jest przy suwaku.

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
    rig.js            pozycje i obroty stawów z kątów pozy (czysty three)
    retarget.js       przeniesienie pozy na kości Mixamo
    aim.js            solver chwytania: kierunek -> kąty
    travel.js         przelot po komorze
    windIdle.js       drgania w wietrze
    Chamber.jsx       szyba, pierścienie, słupki, siatka podłogi, drzwi
    Flyer.jsx         model z Mixamo + kask
    FlyerProxy.jsx    schematyczna sylwetka (fallback Suspense)
    handles.js        które kończyny mają uchwyt i na jakiej kości siadają
    PoseHandles.jsx   uchwyty do chwytania kończyn w scenie
    CameraRig.jsx     orbita + kanoniczne ujęcia (przód/bok/góra)
    Scene.jsx         kompozycja i światło
  poses/
    joints.js         jakie ciało ma stawy i jak się składają ich obroty
    schema.js         definePose / resolvePose — schemat rekordu pozy
    tunable.js        parametry wystawione na suwaki + eksport
    store.js          zapis nazwanych pozycji
    belly/ back/ sit/ head-down/    katalog pozycji
  ui/
    ControlPanel.jsx  panel: pozycja, widok, przemieszczanie, zapis, cue'y
    PoseTuner.jsx     suwaki strojenia
    useHistory.js     cofanie zmian; całe przeciągnięcie = jeden krok
scripts/
  verify-poses.mjs    kontrola pozycji, dźwigni suwaków, retargetu
  glb-skeleton.mjs    czyta hierarchię kości z GLB bez przeglądarki
```

`joints.js` opisuje ciało raz, a `rig.js` raz je interpretuje. Ten sam szkielet czyta
weryfikator, retarget, proteza i solver chwytania, więc nie mogą się rozjechać. Wcześniej
kolejność obrotów była powtórzona w czterech plikach — dodanie nadgarstka znaczyło cztery
zgodne zmiany albo cichy rozjazd.

## Kontrola bez przeglądarki

Headless Chromium tu nie startuje (brak unprivileged user namespaces), więc screenshotów
nie ma — zamiast oglądać, `npm run verify` mierzy:

- **geometria** — czy poza opisuje to, co ma (łuk, wzrok, zasięg w komorze),
- **dźwignia suwaków** — czy każdą częścią ciała da się ruszyć; ten test złapałby
  martwy suwak „Ramiona w przód" bez uruchamiania przeglądarki,
- **symetria i niezależność stron** — jedna liczba znaczy to samo po obu stronach,
  a nadpisanie lewej nie rusza prawej,
- **chwytanie** — cokolwiek da się ustawić suwakiem, da się ustawić chwytem (192 próby
  na pozycję),
- **uchwyty** — czy każdy uchwyt ma swoją kość w modelu i czy przeciąganie rusza
  TĄ kością; mierzone na kościach, nie na rigu, bo tylko tak widać rozjazd między
  jednym a drugim,
- **retarget** — czy prawdziwy szkielet Mixamo przyjmuje dokładnie tę pozę.

Ocena wizualna zostaje po stronie człowieka.

## Stan i co dalej

Zrobione: komora o poprawnych proporcjach, kamera z presetami, przełącznik
obudowy, model z Mixamo z retargetem, przelot i drgania, pełna kontrola nad
ułożeniem ciała (20 kości, każdy staw jako obrót ze skrętem, strony osobno,
chwytanie w scenie i suwaki), zapis i eksport pozycji, cztery bazowe
orientacje z taksonomii IBA.

Cztery pozycje w katalogu to punkt wyjścia do poprawienia, nie gotowiec —
dokładność zna instruktor.

Dalej: komplet 6 pozycji belly (Milestone 1), przejścia i ruch po torze, linie
Dynamic, 2-way, eksport wideo.

Otwarte tematy designu (Q27-Q29 w vaulcie): styl graficzny tunelu, poziom
stylizacji postaci, tryby kamery.
