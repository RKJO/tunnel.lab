# Sala „Tunel” (dawniej „Strefa”, tryb `lobby`) i „Zawody”: model i wypał światła

Spec: `docs/superpowers/specs/2026-12-30-scenerie-tunelu-design.md`. W aplikacji rysuje to `src/scene/HallRoom.jsx`, pliki leżą w `public/hala/`.

```bash
python3.13 -m venv .venv && .venv/bin/pip install "bpy==5.3.1" numpy pillow scipy shapely mapbox_earcut pyoidn fonttools brotli
W=/tmp/hala; P=.venv/bin/python
$P textures/make_textures.py               # deski, wykładzina, płytki, tkanina, ekrany (tylko po zmianie)
$P okna.py $W                              # ekrany, widok za oknami, znak
MPFB_DATA=<mpfb2>/src/mpfb/data LUDZIE_OUT=$W $P ludzie.py   # widzowie → people.blend (ok. 7 min)
$P hala.py glb $W                          # siatka
$P hala.py lobby $W 64                     # dzień
$P hala.py event $W 64 --widzowie $W/people.blend $PWD/widownia.json
$P pakuj.py $W                             # WebP, .glb z meshopt i mnożniki do src/scene/hala.json
```

- `uklad.py`: ściany, trybuna i miejsca przedmiotów, `meble.py`: same przedmioty (pufy, bar, sprzęt, zawody), `geom.py`: siatka i atlas światła, `hala.py`: lampy i wypał, `widzowie.py` i `widownia.json`:
  gdzie kto stoi. Nikt nie stoi za flyerem w ujęciach Swobodna, Przód, Bok i w drzwiach; pilnuj tego przy zmianach.
- `dosadz.py N`: dosadza N osób tam, gdzie nie zasłaniają flyera (teraz 56 osób). Dalsi niż 5 m mają połowę trójkątów.
- Szybka próba: `DZIEL=2` (połowa rozdzielczości), `TYLKO=pano,verts` (wybrane części: `floor,ceil,room,verts,pano`).
- Zmiana jasności całej sali bez wypału: `LOOK.*.gain` w `HallRoom.jsx`.
- Ludzie są wymyśleni, zbudowani z zasobów MakeHuman (MPFB2, CC0). Nie ma tu nikogo ze zdjęć ani znaków FlySpotu.
