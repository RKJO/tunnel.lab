# Sceneria: Niebo (freefall) i hala tunelu

**Data:** 2026-10-07 · **Status:** zaakceptowany w rozmowie z właścicielem, do przeglądu pisemnego ·
**Ścieżka:** architektoniczna (spec → plan → implementacja) · **Gałąź:** `claude/sceneria-niebo`

`docs/plan.md`, część 1, punkt 3: „Otoczenie i scenerie — tunel osadzony w przestrzeni (podłoga,
tło) oraz sceneria nieba: ta sama pozycja pokazana w skoku”. Research:
`docs/research-sceneria-awatary.md` (sekcja 2 i pytania 10–19).

**Zależność:** implementacja startuje po scaleniu PR #16 (eksport wideo na `main`) — sceneria
dotyka `App.jsx`/`Scene.jsx` obok eksportu, a filmy z nieba to główny powód tego etapu.

## Cel

Ten sam Tor, Figura albo Sekwencja pokazane w dwóch światach: w tunelu (komora w generycznej hali)
i w skoku (niebo, chmury przelatujące w górę, ziemia daleko w dole). Przełącznik **Tunel · Niebo**
na listwie Kamera; eksport wideo nagrywa to, co jest ustawione. Klient ogląda efekt także na
telefonie — sceneria ma tam działać, w lżejszej wersji. Fokus: swobodne spadanie.

## Decyzje (rozmowa 2026-10-07)

| # | Decyzja |
| --- | --- |
| D1 | Sceneria przed postacią. Postać to osobna, dłuższa rozmowa (notatki niżej, „Poza zakresem”). |
| D2 | Styl **stylizowany-realistyczny** — realne proporcje i światło, czysty „growy” wygląd. |
| D3 | **Wszystko proceduralnie** (podejście A): drei `<Sky>`, własne chmury-sprite'y z tekstur rysowanych w kodzie, ziemia z shadera, mgła. Zero plików do pobrania. Odrzucone: drei `<Clouds>` (słaba kontrola ruchu w pionie, tekstura z obcego CDN), HDRI Poly Haven (1–7 MB na preset, nieruchome chmury, brak ziemi z góry). |
| D4 | **Trzy presety:** Południe (domyślny), Zachód słońca, Pochmurno. |
| D5 | Kadry: Przód/Bok = horyzont, Góra = ziemia pod flyerem, „Śledź” = kamera towarzysząca. Bez nowych ujęć i bez „bujania” kamery. |
| D6 | Ziemia **generyczna** (pola, lasy, drogi z shadera) + mgła wysokości. Nie przybliża się — ruch dają chmury. Bez cudzego IP. |
| D7 | Prędkość chmur **wg orientacji Pozycji, spowolniona** — tabela km/h × **Tempo** (suwak, domyślnie 10%). |
| D8 | Przesunięcie chmur to **funkcja czasu playera**, nie zegara: pauza stoi, przewijanie wstecz cofa, pętla wraca, eksport jest powtarzalny. |
| D9 | **Generyczna hala** wokół komory z prostych brył. Bez odwzorowania konkretnego tunelu. |
| D10 | Tylko **freefall**. Samolot, spadochron i fazy skoku — następny etap. |
| D11 | Telefon: Niebo działa, lżej (mniej chmur, DPR ≤ 1,5, bez cieni). Edytora na telefonie nie rozwijamy. |
| D12 | Przełącznik, preset i Tempo na listwie Kamera; wybór pamiętany w przeglądarce (`data/store.js`). |
| D13 | Kod nieba ładowany **leniwie** — widz tunelu go nie pobiera. |
| D14 | W Niebie nieaktywne: Szyba, Linie, ujęcia sędziowskie (nie ma komory); cienie wyłączone. |

## Co mówi kod (rozeznanie 2026-10-07, stan gałęzi `claude/wersja-en` = `main` po #16)

1. **`Scene.jsx` ma świat wpisany na stałe:** `<color attach="background" '#0A0908'>`,
   `hemisphereLight`, kierunkowe z cieniem (mapa 1024, frustum ±4 m), wypełnienie od dołu,
   czerwony `pointLight` akcentu marki i zawsze `<Chamber>`. To jedyne miejsce do przebudowy —
   flyerzy, Tory, uchwyty i kamera nie wiedzą nic o otoczeniu.
2. **`<Canvas>` (`App.jsx`):** `shadows`, `dpr={[1, 2]}`, kamera `near 0.1, far 100`,
   `frameloop` jako prop (eksport krokuje scenę przez `advance`). drei 9.122: `<Sky>` (three-stdlib)
   to sześcian o boku `distance`, środek w zerze. OrbitControls: `maxDistance` 20 m.
3. **Komora:** promień 2,13 m, wysokość 5 m, siatka na `y = 0` (poziom lotu), drzwi na poziomie
   siatki. **Kamery:** Swobodna 10 m od osi na 2,0 m, Przód/Bok 6 m, Góra 7,2 m nad siatką;
   OrbitControls pozwalają odjechać dalej.
4. **Zegar:** `Scene.jsx` w `useFrame` dokłada `delta * speed` do `player.time.current`;
   przewijanie ustawia czas wprost. Flyerzy liczą się z `player.time.current − f.dt`.
5. **Orientacja:** każda Pozycja ma ją w danych — `orientationOf(pose)` (`poses/schema.js`) daje
   `belly | back | side | head-up | head-down | door`. Pozycja waypointu to `poseOf(clip, i)`;
   przęsło i postęp w nim liczy `locate(clip, t)` (`anim/clip.js`, dziś nieeksportowane).
6. **Tekstury z kodu:** `scene/netTexture.js` rysuje siatkę na `CanvasTexture` — wzór dla chmur.
7. **Telefon** = `max-width: 720px` (`App.isPhone`, CSS, helpers e2e).
8. **e2e** nie zagląda do grafu sceny — sprawdza DOM i piksele płótna (`export.spec.js`).

## Projekt

### 1. Budowa

```
Scene.jsx
 └─ <Scenery scenery showShell showCompetition flyers player lite>
     ├─ kind = 'tunnel' → TunnelScenery: dzisiejsze tło i światła + <Chamber> + <Hall>
     └─ kind = 'sky'    → lazy(SkyScenery): <Sky> + światła z presetu + <CloudField> + <Ground> + <fog>
```

- `Scene.jsx` zamiast stałego tła, świateł i `<Chamber>` renderuje `<Scenery>`. Props `showShell`
  i `showCompetition` idą do `TunnelScenery`.
- `SkyScenery.jsx` przez `React.lazy` + `Suspense` z fallbackiem „sam kolor nieba presetu” (bez
  czarnego mignięcia).
- **`src/scene/sky.js`** — czysty moduł, bez Reacta (testy w Node): `PRESETS`, `FALL_KMH`,
  `fallSpeed`, `fallTable`/`fallAt` (przesunięcie od czasu), `wrapY` (zawijanie chmur), układ
  chmur z ziarna (`cloudLayout`).
- `anim/clip.js` dostaje `posesAt(clip, t, pose, { poseOf })` — Pozycje na końcach przęsła
  i postęp w nim (te same reguły co `sampleClip`), potrzebne do orientacji w chwili `t`.
- **Zasięg kamery w Niebie:** `SkyScenery` na czas montażu podnosi `camera.far` ze 100 do 1000 m
  (i przywraca po wyjściu), `<Sky distance={1000}>` — narożniki sześcianu (866 m + 20 m odjazdu
  kamery) mieszczą się w `far`. Przy 100 m nie zmieściłaby się ziemia z mgłą.
- Stan w `App.jsx`: `scenery = { kind, preset, tempo }`, zapis/odczyt przez `data/store.js`
  (klucz `tunnel.scenery`), walidacja przy odczycie (nieznane wartości → domyślne).

### 2. Niebo

**Presety** (`PRESETS`, wartości do dostrojenia na zrzutach):

| Preset | Słońce | Niebo (`<Sky>`) | Światło | Chmury | Mgła |
| --- | --- | --- | --- | --- | --- |
| `noon` Południe | wysoko (~60°) | czyste, niebieskie (niska `turbidity`) | białe, mocne | białe cumulusy, średnio gęsto | jasnoniebieska, daleko |
| `sunset` Zachód słońca | nisko (~5°) | ciepły horyzont (wyższe `rayleigh`, `mie`) | pomarańczowe, słabsze, z boku | różowo-złote, rzadziej | ciepła, bliżej |
| `overcast` Pochmurno | ukryte (~35°) | szare, wysoka `turbidity` | rozproszone, płaskie (mocny `hemisphereLight`) | szare, gęsto | szara, blisko |

Każdy preset to obiekt liczb: `sun {elevation, azimuth}`, `sky {turbidity, rayleigh,
mieCoefficient, mieDirectionalG}`, `light {color, intensity}`, `hemi {sky, ground, intensity}`,
`fog {color, near, far}`, `clouds {count, tint, opacity}`, `ground {colors}`. Kierunek
`directionalLight` = kierunek słońca z `<Sky>`, więc cień światła na flyerze zgadza się z niebem.

**Chmury (`CloudField`):** po jednym `InstancedMesh` płaszczyzn zwróconych do kamery na każdy
z 3 wariantów „kłębka” (miękkie koła na `CanvasTexture` 256 px). Układ z ziarna: kolumna
o wysokości `H` = 160 m wokół osi flyera, promień 4–60 m — najbliższe przelatują obok ciała,
dalsze dają głębię; żadna nie zachodzi na strefę flyera (środek ≥ 4 m od osi, połowa rozmiaru
≤ odległość − 2 m). Liczba: `clouds.count` presetu (~100 desktop), na telefonie ×0,4. Pozycja
pionowa każdej: `wrapY(y0 + offset, H)`; przy krańcach kolumny chmura maleje do zera
(`edgeFade`), żeby zawinięcie nie „wyskakiwało”. `depthWrite: false`, sortowanie nie jest
potrzebne przy miękkich krawędziach. Bez Toru (statyczna Pozycja, czas trwania 0) chmury płyną
z zegara ściennego — ta sama konwencja co drgania wiatru w `Scene.jsx`.

**Prędkość (D7):**

| Orientacja | belly | back | side | head-up | head-down | door |
| --- | --- | --- | --- | --- | --- | --- |
| km/h | 200 | 210* | 240* | 250 | 280 | 200 |

\* założenie — do potwierdzenia przez instruktora. Nieznana orientacja → belly.

- `fallSpeed(oriA, oriB, frac)` = interpolacja liniowa między Pozycją bieżącego i następnego
  waypointu wg postępu przęsła — płynne przejście bez osobnego wygładzania.
- Lider = flyer 0 sceny (Tor, Figura z `dt`, Sekwencja po `bakeSequence` — te same `sceneFlyers`,
  które gra player).
- **Przesunięcie jako funkcja czasu (D8):** `fallTable(speedAt, start, end, step = 0.1 s)` całkuje
  prędkość raz, gdy zmieniają się flyerzy; `fallAt(table, t)` interpoluje. Offset w klatce =
  `fallAt(table, playerTime) × tempo`. Tempo zakres 2–100%, domyślnie 10%.

**Ziemia (`Ground`):** ośmiokątny dysk o promieniu 950 m, 60 m pod siatką, z teksturą „patchwork
pól” rysowaną na `CanvasTexture` (jak `netTexture.js`: pola w paskach w kolorach presetu, kępy
lasu, dwie drogi; kafel 80 m bez szwu) na `meshLambertMaterial` — światło i mgła działają same,
bez własnego shadera. Pola ~5 m z 60 m wyglądają jak z wysokości skoku. Mgła (`near` 20–30 m,
`far` 500–900 m wg presetu, po strojeniu na zrzutach) rozmywa horyzont i spina ziemię z niebem; flyer (< 10 m od kamery) mgły nie łapie.
Kolor mgły = kolor horyzontu presetu, żeby ziemia wtapiała się w niebo bez szwu. Bez ruchu —
w minutę freefallu ziemia praktycznie się nie zbliża.

**Światło i cienie:** w Niebie `castShadow` wyłączone, czerwony akcent wyłączony, `hemisphereLight`
z presetu. `Canvas shadows` zostaje (Tunel go używa).

### 3. Hala tunelu (`Hall`)

Z prostych brył, w kolorach obecnej palety (`tokens.css`), bez cudzego IP:

- **Podłoga** hali 1 cm pod siatką (bez walki o ten sam poziom), ośmiokąt pod ścianami, ciemny
  beton (kolor jednolity).
- **Ściany** — ośmiokąt o promieniu 14 m (apotema 12,9 m, za kamerą Swobodną na 10 m), wysokość
  9 m, `side: BackSide`: widać je tylko od środka, więc po odjechaniu kamerą za ścianę (do 20 m)
  widać wnętrze, a nie mur.
- **Strefa wejścia** przy drzwiach (płaska płyta w kontrastowym kolorze), **balustrada** strefy
  widzów na promieniu 7,5 m (za ujęciami Przód/Bok na 6 m, przed Swobodną) z przerwą przy drzwiach,
  **panele świetlne** (emisyjne prostokąty) na każdej ścianie dla rytmu i odbić na szybie.
- Bez sufitu — tło nad halą zostaje `#0A0908`, Góra patrzy w dół i sufitu nie potrzebuje.
- Na telefonie bez zmian (kilkanaście meshy).

### 4. Sterowanie (listwa Kamera)

- Przełącznik **Niebo** (`aria-pressed`, wygląd włączonej warstwy) obok ujęć sędziowskich.
  *Zmiana przy wdrożeniu:* para radio „Tunel · Niebo” wypychała na telefonie „Warstwy” do
  trzeciego rzędu (zwinięty pasek 204 px przy budżecie 165 px — piksele zabrane komorze).
- Przy Niebie: wybór presetu (`<select>`: Południe / Zachód słońca / Pochmurno) i suwak **Tempo**
  (`<input type="range">`, 2–100%, etykieta z wartością).
- W Niebie przyciski Szyba, Linie i ujęcia sędziowskie są `disabled`, a powód mówi stała linia
  statusu listwy („w scenerii Niebo nie ma komory…”) — nie sam `title`, którego nie ma na dotyku.
  Skróty tych przycisków w Niebie nic nie robią. Jeśli przy przełączeniu było aktywne ujęcie
  sędziowskie → Swobodna.
- Na `.scene-wrap` atrybut `data-scenery="tunnel|sky"` (e2e i style).

### 5. Telefon i eksport

- **Telefon:** chmury ×0,4, `dpr` w Niebie `[1, 1.5]`, cienie off. Listwa Kamera jest na telefonie
  (style dotykowe w `tokens.css`), więc przełącznik, preset i Tempo też — bez osobnego układu.
  Publiczny odtwarzacz dla klienta to osobny temat (część 2 planu) — dostanie `scenery` jako prop.
- **Eksport:** bez zmian w `renderVideo` — krokuje czas playera, a chmury liczą się z czasu (D8),
  więc film z Nieba wychodzi płynny i powtarzalny. Cienie off w Niebie skracają render.

## Testy

- **Jednostkowe** `src/scene/sky.test.mjs`: każdy preset ma komplet pól i sensowne zakresy;
  `FALL_KMH` pokrywa wszystkie `ORIENTATIONS`; `fallSpeed` na krańcach przęsła = prędkości Pozycji,
  w środku — średnia; `fallTable`/`fallAt` rosnące, `fallAt(start) = 0`, interpolacja między
  krokami, czas poza zakresem przycięty; `wrapY` zawsze w `[−H/2, H/2)`, także dla ujemnych;
  `cloudLayout` deterministyczny dla ziarna i omija r < 4 m.
- **e2e** `e2e/scenery.spec.js`: przełączenie na Niebo ustawia `data-scenery="sky"`, górny prawy
  pas płótna jasny (w Tunelu ciemny), Szyba i ujęcia sędziowskie nieaktywne; zmiana presetu zmienia
  kolor pasa; wybór i Tempo przetrwają przeładowanie; powrót do Tunelu przywraca ciemne tło; eksport
  w Niebie daje plik MP4 (wzorem `export.spec.js`); telefon — Niebo się renderuje, brak błędów
  w konsoli. Piksele z `locator.screenshot()` dekodowane w przeglądarce — bez nowej zależności.
- **Zrzuty dla właściciela:** każdy preset w ujęciach Bok, Góra, Śledź + hala w Swobodnej —
  w handoffie.
- Dotychczasowe: front, eslint, build, `verify`, e2e — zielone.

## Ryzyka

- **Overdraw chmur na telefonie** — budżet ×0,4 i `dpr 1.5` to szacunek, nie pomiar; zmierzyć na
  emulacji, w razie potrzeby obniżyć liczbę w presecie.
- **Wygląd proceduralnego nieba bywa „CG”** — presety stroimy na zrzutach z właścicielem; liczby
  siedzą w jednym module.
- **Prędkości back/side** są założeniem — tabela w jednym miejscu, zmiana to jedna liczba.
- **Hala a ujęcia:** ściany za kamerą Swobodną; sprawdzić zrzutami przy 1280×720 i 1400×900, że
  nic nie zasłania komory.

## Poza zakresem

- **Samolot, spadochron, fazy skoku** (wyjście, otwarcie, odlot) — następny etap scenerii.
- **Postać / awatary** — osobna rozmowa. Notatki z 2026-10-07: właściciel nie robi Blendera; chce
  kilku propozycji (realistyczny flyer w kombinezonie tunelowym oraz postać „fun” w stylu Fortnite —
  styl, nie kopie postaci), kask + gogle zamiast twarzy, jedno ciało w formacjach (różne kolory),
  **logo na kombinezonie wymienne w aplikacji** (Made4 domyślnie, sponsor później), kluczowa
  funkcja = podmiana awatara na nagranym Torze. Kierunek do omówienia: generator AI przez API/MCP
  (Meshy/Tripo) z próbą na darmowych planach. `xbot.glb` (Adobe) wymienić przed publikacją filmów.
- Publiczny odtwarzacz na stronę, wolumetryczne chmury, HDRI, wiele pór dnia poza trzema presetami,
  bujanie kamery.
