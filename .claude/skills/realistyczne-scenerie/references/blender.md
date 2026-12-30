# Bryła i tekstury z Pythona

## Środowisko

`pip install bpy numpy pillow scipy pyoidn` (moduł `bpy` wymaga konkretnej wersji Pythona, dziś 3.13). Bez okna, bez dodatków.

## Bryła

- Trzymaj wymiary w stałych i tabelach na górze pliku. Kadłub, ciało, karoseria: tabela przekrojów
  `(położenie, połowa szerokości, spód, wierzch, promień dolny, promień górny)` i pierścienie o stałej liczbie punktów.
- Płaty (skrzydła, stateczniki, zastrzały) z jednego profilu i listy przekrojów. Bryły obrotowe (gondole, koła, lampy) z profilu.
- Okna jako osobne płytki 6 mm nad poszyciem, z funkcji „punkt na powierzchni”, nie wycinane operacjami logicznymi.
- To, co widać przez otwór, zbuduj naprawdę: ściana wewnętrzna, krawędź blachy, jasny koniec wnętrza.
- Wspólne przekroje dla skorupy i wnętrza, inaczej na krawędzi zostaje szpara.
- Części ruchome w osobnych obiektach z zerem w osi obrotu.
- Budżet: pojazd 10–30 tys. trójkątów, sala do 150 tys. Więcej detalu daje mapa normalnych.

Pomiar ze zdjęcia: odtwórz kamerę z kilku znanych wymiarów, nałóż siatkę na zdjęcie, popraw liczby, sprawdź na drugim zdjęciu.

## Tekstury

- Maluj w metrach (NumPy + PIL): każdy kawałek ma swoją komórkę w atlasie i skalę px/m. Potrzebna gęstość = piksele ekranu / metry w kadrze z najbliższej kamery.
- Trzy kanały naraz: kolor, wysokość (→ normalna), szorstkość. Zużycie dokładaj do wszystkich trzech.
- Linie i kształty z odległości ze znakiem, krawędź rozmyta na 1–1,4 px. Napisy z fontu, z lustrem tam, gdzie siatka jest odbita.
- Falowanie blachy ok. 1,5° po wzmocnieniu; więcej wygląda jak zgnieciona folia. Nity w kolorze lakieru, widać je po błysku.
- Szum wieloskalowy: duży na odcień, średni na brud, wydłużony na zacieki. Każda blacha odcień ±1,5% i połysk ±0,03.
- Małe elementy z próbnika kolorów w atlasie: jedno wywołanie rysowania.

## Pliki

GLB przez `gltf-transform weld` i `meshopt`; kolor WebP q84, normalne AVIF 4:4:4, mapa światła WebP q88 w sRGB z mnożnikiem. Samolot: 0,9 MB, sala: 2 MB.
