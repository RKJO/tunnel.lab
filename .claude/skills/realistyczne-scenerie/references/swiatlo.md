# Światło: wypał i materiał

## Wypał w Cycles

1. Drugi zestaw UV (`smart_project`, odstęp wysp 0,002–0,003) na jednym złączonym obiekcie. 2048² starcza na pojazd i na salę.
2. Światła takie, jakie widać w aplikacji: ta sama panorama nieba i kierunek słońca, okna i lampy w tych samych miejscach.
   Do dolnej półkuli dołóż światło odbite od ziemi (słoneczne pole: albedo ok. 0,15).
3. `bake(type='DIFFUSE', pass_filter={'DIRECT','INDIRECT'})` bez koloru daje E/π. Tło obrazu ustaw na −1, żeby znać maskę wysp.
4. Odszum OIDN filtrem `RTLightmap`, puste piksele wypełnij najbliższą wyspą aż do brzegu.
5. Zapis: podziel przez mnożnik (99,9 percentyl), sRGB, 8 bitów z ditheringiem ±0,5. Mnożnik idzie do małego JSON-a.
6. Długi wypał: kilka części po 16–24 próbki z innym ziarnem, uśrednione. Restart maszyny kosztuje wtedy jedną część.

Obiekt, który obraca się względem słońca o więcej niż ok. 5°, nie może mieć wypalonego słońca: wypal samo niebo i zasłonięcie.

## Materiał w three.js

- **Matowe wnętrze:** `MeshBasicMaterial` z `lightMap`. three dzieli `lightMap` przez π, więc intensywność = π × mnożnik.
- **Lakier, metal, szkło:** `MeshStandardMaterial` z podmienionymi `lights_fragment_begin/maps/end` (`src/scene/samolotMaterial.js`):
  rozproszone z mapy, odbicie z `envMap`, błysk słońca × maska z mapy światła. Sprawdzaj, czy podmieniany fragment istnieje, i rzuć błąd, gdy nie.
- Własna `envMap` w materiale, gdy otoczenie bohatera ma ciemnieć niezależnie od obiektu.
- `normalScale.y = −1` i `flipY = false` przy UV z glTF.
- Podłoga i płytki: panorama rzutowana na pudełko sali, żeby odbicie okna leżało pod oknem.
- Szkło gładkie: płaskie tafle, ograniczony błysk; walec z jednym światłem robi smugi.

## Bohater w scenie

Bohater ma światło na żywo, dobrane do wypału: te same kierunki, kolor i proporcje. Gdy wchodzi w cień obiektu, policz zasłonięcie słońca
kilkoma płytami i kilkoma punktami ciała zamiast map cieni. Sylwetka w cieniu potrzebuje światła odbitego od dołu i od tyłu, inaczej jest czarną plamą.
Stopy na podłodze: miękka ciemna plama.

## Kontrola

Porównaj histogram zrzutu i zdjęcia: mediana, 5 i 95 percentyl, nasycenie. Za ciemne: najpierw światła wypełniające i wzmocnienie w aplikacji, potem nowy wypał.
