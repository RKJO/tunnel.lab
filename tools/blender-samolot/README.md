# Samolot w Niebie: Short SC.7 Skyvan

W aplikacji rysuje go `src/scene/Plane.jsx`, ruch i kamerę liczy `src/scene/skok.js`, pliki leżą w `public/samolot/`.

```bash
python3.13 -m venv .venv && .venv/bin/pip install "bpy==5.3.1" numpy pillow scipy pyoidn
W=/tmp/samolot; P=.venv/bin/python
mkdir -p $W/tex && $P malowanie.py $W/tex           # poszycie: barwy Made4, nity, zabrudzenia
$P wypal.py $W 64            # siatka i światło; `--podglad` = szybkie rendery, `--siatka` = sama siatka
$P pakuj.py $W               # WebP, AVIF i .glb do public/samolot/
```

- `skyvan.py`: cały samolot z liczb (przekroje kadłuba, skrzydło, ogon, silniki, podwozie). Wymiary z danych typu, reszta zmierzona ze zdjęć.
- Światło jest wypalone dla kursu `HEADING` z `skok.js`. Zmieniasz kurs albo słońce w `sky.json`? Wypal od nowa.
- W konsoli `tunnelJump(5.6)` zatrzymuje ujęcie na tej sekundzie, `tunnelJump()` puszcza je dalej.
- Barwy są wymyślone. Zdjęcia prawdziwych Skyvanów posłużyły tylko do porównań i nie ma ich w repo.
