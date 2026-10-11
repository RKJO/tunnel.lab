# Realistyczne Niebo w przeglądarce — projekt (2026-10-10)

Następca proceduralnego Nieba ze specu `2026-10-07-sceneria-niebo-hala-design.md`, które właściciel odrzucił
(„nawet nie procent”) i które jest schowane za flagą `tunnel.sky`. Spec powstał w oknie pracy autonomicznej
(2026-10-10 22:40 → 2026-10-11 12:00): decyzje podjąłem sam po dyskusji dwóch modeli (Opus, Fable; dwie rundy —
propozycja i wzajemna krytyka) i każdą właściciel może odwrócić. Lista decyzji: sekcja 9.

## 1. Cel i poprzeczka

Ta sama pozycja i ten sam Tor pokazane w swobodnym spadaniu, **na żywo** w aplikacji i w publicznym odtwarzaczu.

- **Wzorzec wyglądu:** filmy z Blendera „Carving nad Podhalem”
  (https://claude.ai/artifact/5t6HzmaoK9rX5fq17qF9cz; właściciel 2026-10-10: „moim zdaniem było spoko”) — prawdziwy
  teren Podhala, pole cumulusów wokół flyera, słońce 38°, zamglenie 28 km, ujęcia Bok / Swobodna / Góra.
- **Uczciwa granica:** Cycles liczy klatkę 20–40 s, przeglądarka ma kilkanaście ms. Teren, światło i zamglenie da
  się zrobić blisko wzorca; chmury będą obrazami tych samych chmur, nie symulacją objętości.
- **Źródło terenu:** teraz własne dane (opcja C właściciela), później Google Photorealistic 3D Tiles jako drugie
  źródło na tym samym przełączniku. Miejsce: Podhale, to samo co w filmach.
- **Poza zakresem:** samolot, otwarcie spadochronu, odlot, lądowanie; pory dnia inne niż jedna wypalona.

## 2. Założenie nośne

Kamera nie odchodzi od osi spadania dalej niż ~20 m, a flyer nie przesuwa się w poziomie. Widok świata zależy więc
praktycznie tylko od wysokości. Stąd: **żadnych kafli ani LOD w locie** — teren i chmury przygotowujemy raz, pod
jedną oś zrzutu (10 km na południe od lotniska Nowy Targ, teren 769 m n.p.m.).

## 3. Układ świata (kontrakt między narzędziami a aplikacją)

- Lokalny układ w punkcie zrzutu, metry: **X = wschód, Y = góra (0 = poziom morza), Z = południe** (−Z = północ).
- Początek (0, 0, 0) leży na osi zrzutu na poziomie morza. Blender ma X = wschód, Y = północ, Z = góra i początek
  w lotnisku (`scene.py`: `LAT_C, LON_C`, `FLYER_XY = (0, −10 000)`); przeliczenie:
  `x = Xb − FLYER_X`, `y = Zb`, `z = −(Yb − FLYER_Y)`.
- Flyerzy i kamera zostają przy zerze studia. Grupa świata przesuwa się o `−wysokość(t)`; wysokość z istniejących
  `fallTable` / `fallAt` / `carryLoops` (`src/scene/sky.js`), tempo 100 % (prawdziwe ~55 m/s). 4000 → 1000 m trwa
  ~54 s; zawinięcie pętli chowa krótkie przygaszenie do koloru mgły.

## 4. Teren

- **Dane:** DEM Copernicus GLO-30 (58 × 67 km, oczko ~20 × 31 m, 362–2604 m), ortofoto GUGiK 11,6 × 15,6 km po
  1,6 m, mozaika Sentinel-2 cloudless (EOX).
- **Siatka:** jedna statyczna, błąd geometryczny rośnie z odległością od osi (cel ≤ 1,5 mrad widziany z osi):
  ~190 tys. trójkątów (pełna), ~60 tys. (`lite`, telefon), ~18 tys. (`soft`, programowy WebGL w e2e). Algorytm: RTIN
  (prawo-trójkątna siatka nieregularna, bez szczelin) z progiem zależnym od odległości punktu od osi.
- **Format:** własny, bez nowych zależności: `terrain-<poziom>.bin` = `Uint32 nVerts, Uint32 nIdx,
  Float32[nVerts×3], Uint32[nIdx]` (pozycje już w układzie z sekcji 3). UV nie ma — shader liczy je z pozycji XZ.
- **Tekstury (WebP), zagnieżdżone i mieszane w shaderze:** `near` 3,3 × 3,3 km po 1,6 m (2048²), `mid` całe
  ortofoto po 5,7 m (2048 × 2752), `far` Sentinel 58 × 67 km po 16 m (3552 × 4096). Kolory ortofoto dopasowane do
  satelity offline. Razem ~3–4 MB.
- **Materiał:** nieoświetlony (zdjęcia są już oświetlone), wzmocnienie 0,65 jak w `scene.py`, bez N·L.
- **Krawędź świata:** dane kończą się 26–36 km od osi, gdzie przy mgle 28 km zostaje ~34 % kontrastu — widać.
  Docelowo pierścień do ~120 km z GLO-90 i krzywizna Ziemi w vertex shaderze. **W pierwszym kroku** kołnierz
  w kolorze zamglonego terenu; pierścień dochodzi, gdy na zrzucie z 4000 m krawędź będzie przeszkadzać.
- **Opis:** `terrain.json` — punkt zrzutu (lat, lon, wysokość terenu), zasięgi tekstur w metrach, poziomy siatki,
  źródła i licencje.

## 5. Atmosfera i światło

- **Perspektywa powietrzna:** własny fragment GLSL, wzór z filmów: `mgła = 1 − exp(−d / 28 km)`, mieszanie do koloru
  nieba przy horyzoncie. Jedna funkcja `applyAerial(material)` wstrzykiwana przez `onBeforeCompile` — ta sama zadziała
  później na materiałach kafli Google.
- **Niebo:** kopuła z panoramy wypalonej w Blenderze z tego samego nieba co filmy (equirect 2048 × 1024, ~0,2 MB).
- **Awatary:** mała wersja tej panoramy jako mapa otoczenia tylko w Niebie + jeden `directionalLight` w kierunku
  wypalonego słońca (elewacja 38°, obrót 290° jak `scene.py`). Szybka kasku ma dziś `RoomEnvironment` na sztywno
  (`Flyer.jsx`) — w Niebie ma odbijać niebo. Jasność awatara strojona do klatki z filmu.
- `@takram/three-atmosphere` i `three-clouds` **nie teraz**: wymuszają `EffectComposer` na całej klatce; wracają
  przy wariancie Google.

## 6. Chmury

**Zmiana 2026-10-11 (po referencji właściciela):** chmury filmu (`clouds.py`, szum z węzłów w pudełku) wyglądały jak
gładkie szare bryły. Nowa metoda poniżej zastępuje pierwotny plan „każda chmura wypalona osobno + głębia”.

- **Kształt:** siatka gęstości liczona w numpy i zapisana jako OpenVDB (`tools/blender-scenery/cumulus.py`):
  hierarchia kul (kłęby na kłębach), płaska podstawa, szum fraktalny na krawędziach. Pięć kształtów wzorcowych
  (`ARCHETYPES`: płaska, dwie średnie, strzęp; wieża odpadła razem z gęstszym wariantem nieba).
- **Światło:** Cycles, Volume Scatter g = 0,35, 64 odbicia w objętości, niebo i ekspozycja filmu. Wybrane pomiarem;
  funkcja Mie i wariant „hybrydowy” wyszły gorzej (opis w `volume_material`).
- **Atlas:** każdy kształt wypalony rzutem prostokątnym z 8 azymutów × 7 elewacji (−30…+30° co 10°), komórka 256 px,
  bez mgły. Słońce stoi w świecie, więc kolumna azymutu niesie własne światło — chmur się nie obraca.
- **Pole:** kopie kształtów w różnej skali o wspólnej podstawie 2200 m n.p.m., w skupiskach, do 30 km od osi; nic
  bliżej niż 2,6 km (tam elewacja wychodzi poza ±30° atlasu). Właściciel 2026-10-11 wybrał niebo pogodne: ok. 10 %
  pokrycia, 1095 chmur (`FIELD`); wariant gęstszy z wieżami odrzucony i usunięty.
- **Chmury największe na ekranie** (6 sztuk, `NEAR`): własny pasek widoków 512 px z prawdziwego azymutu — komórka
  atlasu 256 px byłaby u nich powiększana dwukrotnie. Tylko poziom `full`; telefon i programowy WebGL biorą atlas.
- **Przełącznik „Chmury”** na liście Sceneria (`scenery.clouds`, domyślnie włączony; właściciel 2026-10-11, zamiast
  odrzuconej wysokiej warstwy drobnych chmur): włączony = pełne pole; wyłączony = słoneczny dzień — co dwunasta
  chmura pola (`FIELD['few']`, `field.few` z własną maską cieni `shadow-few.webp`), mgła o zasięgu ×1,7 i teren
  żywszy, lekko w barwie słońca (`SKY_FAIR` w `sky.js`). Kopuła nieba jest w obu stanach ta sama.
- **W aplikacji:** `src/scene/sky/Clouds.jsx` — jedna siatka instancji w przebiegu tła, prostokąty zwrócone do
  kamery, przenikanie dwóch sąsiednich wierszy elewacji, mgła `aerialMix`. Kolejność rysowania stała (od
  najdalszej), bo kamera nie odchodzi od osi.
- **Dlaczego nie cała scena w Blenderze:** Cycles nie instancjonuje objętości — 1129 kopii zajęło 24 GB i proces
  został zabity. Stąd atlas kształtów zamiast renderu pola.
- **Cienie:** maska cieni pola na poziomie morza (`shadow.webp`); shader terenu cofa punkt promieniem słońca wg jego
  wysokości. Chmury nie cieniują siebie nawzajem.
- **Czego nie ma:** przelotu przez chmurę, chmur bliżej niż 2,6 km, jaśniejszej tonacji (właściciel wybrał filmową).
- **Plan zapasowy na wygląd:** gotowe zbiory VDB — darmowy CGHeven (CC0), płatne 25–200 USD; chmura Disneya ma
  licencję CC BY-SA 3.0 i odpada bez decyzji prawnej.

## 7. Rysowanie i wydajność

- **Dwa przebiegi:** tło (teren, niebo, chmury) własną kamerą o tej samej orientacji i FOV (near 50 m, far 300 km),
  potem `clearDepth` i flyerzy jak dziś. Jedna kamera z near 0,2 m dawałaby ~120 m rozdzielczości głębi na 20 km
  (migotanie grani Tatr). Wzorzec jak `Hud` z drei: `useFrame` z dodatnim priorytetem przejmuje rysowanie, a
  `advance()` z eksportu wideo idzie tą samą ścieżką. MSAA i cienie flyerów bez zmian.
- **Budżet podawany w ms/Mpx**, nie „w 1080p”: `dpr={[1, 2]}` w `App.jsx` oznacza 5,2 Mpx na laptopie 2880 × 1800.
  W Niebie ograniczamy dpr (mechanizm już jest dla telefonu). Cel: tło ≤ 4 ms przy 2 Mpx na zintegrowanej grafice.
- **Poziomy:** `full` (desktop), `lite` (telefon: siatka 60 tys., mniejsze tekstury, mniej chmur, dpr ≤ 1,5, ≥ 30
  kl./s), `soft` (SwiftShader, wykrywany po nazwie renderera: siatka 18 tys., bez mapy otoczenia, jeśli pomiar
  pokaże, że kosztuje). e2e dalej startują poza Niebem; testy Nieba mierzą klatkę, cel ≤ 160–200 ms.
- **Pamięć GPU:** ~150 MB tekstur terenu + chmury; KTX2 dopiero, gdy pomiar na telefonie tego zażąda.

## 8. Dane, licencje, atrybucja

- **Sentinel-2 cloudless (EOX):** warstwy 2018–2025 są na CC BY-NC-SA 4.0 (niekomercyjne) — sprawdzone w
  https://cloudless.eox.at/license-non-commercial i w `WMTSCapabilities.xml`. `prep.py` i dawny handoff mylnie
  podawały CC BY dla 2018. **Używamy warstwy 2017 (`s2cloudless-2017_3857`, CC BY 4.0)**; filmy wyrenderowane
  z warstwy 2018 przed publikacją trzeba przeliczyć.
- **Copernicus DEM GLO-30** i **ortofoto GUGiK** — wolne z podaniem źródła (do potwierdzenia brzmienie przypisów).
- **Pasek atrybucji** w Niebie od pierwszego wdrożenia: EOX / Sentinel-2 cloudless 2017, Copernicus, GUGiK. Później
  przyjmie logo Google.
- Dane źródłowe (`terrain.npy`, `ortho.jpg`, `sat.jpg`) zostają poza gitem; do repo trafia tylko wynik w
  `public/sky/podhale/` i skrypty, które go odtwarzają.

## 9. Decyzje podjęte bez właściciela (do odwrócenia)

1. Dwa przebiegi rysowania zamiast sztuczek z buforem głębi.
2. Siatka RTIN własnym skryptem i własny format binarny — zero nowych zależności.
3. Jedno wypalone słońce jak w filmach; dawne pory dnia (Południe / Zachód / Pochmurno) znikają z Nieba.
4. Chmury jako impostory z Cycles; raymarching tylko jako plan B na desktopie.
5. Warstwa satelitarna 2017 zamiast 2018 (licencja).
6. Prototyp pokazuje prawdziwy awatar (Czarny), nie X Bota — inaczej oceniałoby się „wklejonego ludzika”.
7. Niebo zostaje za flagą `tunnel.sky` do akceptacji chmur; nic z tego nie idzie do `main` bez właściciela.

## 10. Etapy (każdy kończy się obrazem do oceny)

0. **Prototyp** (poza aplikacją, jedna strona): teren + niebo + awatar obok klatki z filmu; chmury w dwóch
   wariantach (A: impostory z głębią, najbliższa na 1,2 km; B: A + próba bliższej chmury). Pomiar ms/klatkę.
1. **Teren, światło, atmosfera w aplikacji** — za flagą, PR nr 1.
2. **Chmury w aplikacji** — PR nr 2.
3. **Telefon, wydajność, e2e, atrybucja, wdrożenie** — PR nr 3; dopiero tu Niebo wraca na listę Sceneria.
4. Później: Google 3D Tiles jako drugie źródło (`scenery.terrain`), pierścień do 120 km, przelot przez chmurę.

## 11. Ryzyka i jak je sprawdzamy

| Ryzyko | Sprawdzenie |
| --- | --- |
| „Morfowanie” bliskiej chmury przy 55 m/s | prototyp, 10 s ruchu w ujęciu Bok |
| Ostrość ziemi z 1000 m (pas 1,65–6 km ma 5,7 m/px) | zrzut ujęcia Góra z 1000 m |
| Krawędź świata z 4000 m | zrzut ujęcia Swobodna z 4000 m |
| Awatar „wklejony” w tło (inny tone mapping niż wypalone tło) | awatar w prototypie obok klatki z filmu |
| Koszt na zintegrowanej grafice i telefonie | ms/klatkę w prototypie, potem na sprzęcie właściciela |
| Eksport wideo przez drugi przebieg | test eksportu w etapie 1 |
| Jakość mozaiki 2017 nad Tatrami | porównanie z 2018 na zrzucie |

## 12. Testy

- Jednostkowe: przeliczenie układu, wysokość(t), wybór poziomu, parser `terrain.bin`.
- e2e (ręcznie i na `main`): Niebo wstaje za flagą, zmiana wysokości zmienia obraz, eksport wideo działa,
  klatka na programowym WebGL w budżecie.
- Obraz: po każdym etapie strona ze zrzutami obok klatek z filmu — ocenia właściciel.
