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
- Skoczkowie, pasy i światła nie są w pliku samolotu: `src/scene/zaloga.js`, `Jumpers.jsx`, `PlaneBits.jsx`. Smugi za silnikami i strzępy chmur: `JumpAir.jsx`.
- Barwy są wymyślone. Zdjęcia prawdziwych Skyvanów posłużyły tylko do porównań i nie ma ich w repo.

## Kołysanie: skąd się bierze

`src/scene/samolotRuch.js` całkuje liniowy model lotu: pochylenie i wznoszenie osobno, przechylenie i odchylenie osobno.

| Co | Wartość | Skąd |
| --- | --- | --- |
| Masa własna, skrzydło, rozpiętość | 3331 kg, 35,12 m², 19,79 m | [Wikipedia, Short SC.7 Skyvan](https://en.wikipedia.org/wiki/Short_SC.7_Skyvan), 2027-01-01 |
| Masa w ujęciu | ok. 4200 kg | pusty + pilot, 400 kg paliwa, czterech skoczków po 95 kg (założenie) |
| Prędkość i wysokość | 43 m/s (155 km/h), 4000 m | założenie; przeciągnięcie z klapami to 111 km/h (Wikipedia) |
| Pochodne aerodynamiczne, momenty bezwładności | w kodzie | szacunek z geometrii, nie pomiar |
| Turbulencja | widmo Drydena, sigma 0,9 m/s | MIL-F-8785C, powietrze lekko niespokojne (założenie) |
| Pilot | trzyma poziom i trymuje | założenie |

Wychodzi z tego pochylenie o okresie ok. 3 s i wężykowanie o okresie ok. 5 s. Gdy skoczek schodzi z bramy, 2,6 m za środkiem ciężkości,
samolot opuszcza nos o ok. 2–3° i pilot go wyrównuje.
