# Scenerie tunelu: Studio, Strefa lotów, Zawody

**Data:** 2026-12-30 · **Gałąź:** `claude/scenerie-tunelu` · **Prośba właściciela:** trzy nowe scenerie obok „Tunel”, „Przekrój” i „Niebo”

## 1. Układ funkcjonalny

| Sceneria (klucz `hall`) | Po co | Co widać | Światło |
| --- | --- | --- | --- |
| **Studio** (`studio`) | pokazać samą figurę, zdjęcie na voucher, okładka, rolka | sama komora na postumencie w ciemnej pustce, bez ludzi, mebli i lamp | sześć kierunków z suwakami: Przód, Prawo, Tył, Lewo, Góra, Dół. Źródeł nie widać |
| **Strefa lotów** (`lobby`) | „tak wygląda miejsce, w którym będziesz latać” | jasna sala z dnia: okna, dębowa podłoga, czarny raster sufitu, granatowe i czerwone siedziska, recepcja, ekrany. Bez ludzi | dzień z okien i ciepłe reflektory, wypalone w Blenderze |
| **Zawody** (`event`) | emocje: pokaz, zawody, rolka | ta sama sala wieczorem: czerwone światło, ekran LED, balony, taśma, widzowie z telefonami | przygaszone, z ekranu i reflektorów na komorę, wypalone |

Zasady:

1. Flyer, Tory, uchwyty, linie sędziowskie i kamery nie wiedzą nic o scenerii. Nic nie zasłania flyera w ujęciach Swobodna, Przód, Bok, Góra,
   Sideline, Centreline i w drzwiach.
2. Suwak „Światło” (25–250%) działa w każdej z nich i mnoży całość. W Studiu dochodzą kierunki.
3. Warstwa „Szyba” chowa szybę i wszystko nad nią, jak dotąd.
4. Inspiracja zdjęciami, nie kopia: bez logo i nazwy FlySpotu, znaki tylko Made4 / The Tunnel Lab. Ludzie są wymyśleni, nie ze zdjęć.
5. Pliki sceny doczytują się dopiero po wyborze. Budżet: do 3 MB na Strefę i Zawody razem, do 25 wywołań rysowania, do 150 tys. trójkątów,
   bez świateł na żywo poza tymi dla flyera. Telefon dostaje to samo.
6. Domyślna sceneria się nie zmienia. Stare zapisy w przeglądarce działają.

> **Zmiana 2026-12-31:** dawny ciemny Tunel (hala z desek) znika z listy, a Strefa (`lobby`) nazywa się teraz „Tunel” i jest domyślna.
> Sala jest większa (x od −13,5 do 15, z od −10 do 12), z trybuną pod ścianą +X i ok. 130 widzami. Kamera nie wychodzi
> z sali, a rzeczy między nią a tunelem znikają (`cameraRoom.js`, `occlusion.js`). Budżet podniesiony: 3,7 MB na obie sceny, ok. 310 tys.
> trójkątów w Zawodach. Aktualne wymiary i układ: `tools/blender-hala/uklad.py`; niżej stan z 30 grudnia.

## 2. Umowa przestrzenna (three.js, metry, y w górę, siatka komory y = 0)

Komora: promień 2,134, szyba do 5 m, 12 paneli, pierścień podłogi do r = 2,534. Kąty od +X ku +Z. Drzwi 45°. Kamery (oko 2 m):

- Swobodna: kąt 165°, r = 10, czyli (−9,66; 2,0; 2,59), cel (0; 2,2; 0), pole 50°. Patrzy ku +X, prawa strona kadru to +Z, lewa −Z.
- Przód (0; 2,2; 6). Bok (6; 2,2; 0). Góra (0; 7,2; 0), patrzy w dół wewnątrz tuby. Drzwi widza: kąt 45°, r = 2,6 (telefon 4,2), y = 1,7.
- Sędziowie: kąty 75° i 165° (i oś 255°), r ok. 4, y = 2. Obrotem widz dojeżdża do 20 m, więc ściany i sufit są jednostronne (widać tylko od środka).

Sala: x od −12,5 do 12,5, z od −9 do 11, sufit y = 4,6 (poza komorą). W suficie okrągły otwór r = 3,6 z ciemnym bębnem do y = 6,8.
W nim, nad szybą (y = 5–6,8), biała podświetlona tuba komory z małym znakiem Made4.

- Ściana −Z (lewa w kadrze): okna od podłogi do sufitu, za nimi rozmyta zieleń i niebo.
- Ściana +Z (prawa): czarna siatka drobnych płytek z jasną fugą, na niej ekrany i tablica lotów.
- Ściana +X (za komorą): recepcja z ryflowanym frontem, czerwona kotara i płytki (bliżej +Z), gładka szaroniebieska ściana za flyerem. Bliżej drzwi czarna rama śluzy (kąt 45°, r 2,6–5).
- Ściana −X (za kamerą): granatowe kotary na całą szerokość; w Zawodach przed nimi ekran LED.
- Podłoga: dębowe deski wzdłuż X, wokół komory grafitowa wykładzina do r ok. 4,2.
- Siedziska: okrągłe, granatowe, z wałkiem jako oparciem, jedno czerwone; poza osiami kamer.

## 3. Jak to jest zbudowane

- **Światło sali jest wypalone** w Blenderze (Cycles) do map światła; w przeglądarce ściany, meble i ludzie to kolor × mapa, bez świateł
  na żywo. Tak robi się dziś realistyczne wnętrza w sieci: [Belle Oaks](https://discourse.threejs.org/t/belle-oaks-an-8-gb-district-rebuilt-as-a-13-mb-3d-map-with-baked-light/97586),
  [Maverick Frame](https://maverickframe.com/blog/baked-lighting-three-js/). Na żywo świecą tylko światła flyera, dobrane do wypału.
- Podłoga i płytki odbijają panoramę sali z poprawką na jej wymiary, więc okno odbija się pod oknem. Szyba to 12 płaskich tafli.
- Raster sufitu to prawdziwe blaszki; z daleka schodzą się do średniego koloru, żeby nie migotały.
- Z kamery nad sufitem sala jest makietą bez dachu.
- **Widzowie:** 16 wymyślonych sylwetek z MakeHuman (CC0), światło w wierzchołkach. Miejsca w `tools/blender-hala/widownia.json`: nikt nie
  stoi za flyerem w stałych ujęciach. Publiczność się nie rusza.

## 4. Jak powstało

Badanie w sieci, czterech specjalistów (światło, materiały, głębia, kolory) i osobno twórca postaci, potem dwie tury krytyki przez
niezależnych „grafików” na zrzutach obok zdjęć. Taki układ, budowniczy i krytyk ze zdjęciem wzorcowym, opisują też prace o scenach 3D
z agentami ([SceneAssistant](https://arxiv.org/abs/2603.12238), [Planner–Actor–Critic](https://arxiv.org/abs/2601.05016)).

Tura 1 znalazła m.in. ucięty znak Made4, ludzi zlewających się z flyerem, sufit zasłaniający widok z góry i za ciemne Zawody. Tura 2:
blaszki rastra odwrócone tyłem, znikającą siatkę, samochody za oknem węższe niż człowiek i powtarzających się widzów. Wszystko to poprawione.

Zostawione świadomie: słupek szyby na środku ujęć Przód i Bok (kamery są wspólne dla wszystkich scenerii), czarna rama śluzy z brzegu tych
ujęć, uproszczone twarze widzów z bliska.
