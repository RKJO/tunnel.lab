# Czarny na made4.pl — film z ruchów Mixamo

Scenka w sekcji „Zobacz w 3D” (właściciel 2026-10-27): Czarny wchodzi po skosie przed czerwoną kartę biblioteki,
staje, pokazuje karty otwartą dłonią, staje, macha i znów staje; od pokazywania film się zapętla
(`server/www/static/www/site.js`). To gotowy film,
nie żywe 3D — **po każdej zmianie awatara trzeba go wyrenderować od nowa**, inaczej strona pokazuje starego Czarnego.

Klipy Mixamo (Waving, walking, left turn 90, idle) leżą poza repo w `~/workspace/priv/awatary-src/mixamo/`
(inny katalog: zmienna `MIXAMO_DIR`). Surowych plików Mixamo nie rozdajemy, więc nie trafiają do repo.

1. Klatki z Blendera do pustego katalogu, dwa procesy naraz (~5 min na laptopie bez GPU). Pusty, bo Blender kończy
   się kodem 0 także wtedy, gdy `sequence.py` odmówi renderu, a stare klatki poszłyby dalej jak nowe:

       rm -rf /tmp/czarny
       blender -b --factory-startup -P tools/avatars/site-anim/sequence.py -- tools/avatars/site-anim/czarny.json /tmp/czarny 1 210 &
       blender -b --factory-startup -P tools/avatars/site-anim/sequence.py -- tools/avatars/site-anim/czarny.json /tmp/czarny 211 9999 &
       wait

2. Film „kolor u góry, maska u dołu” i plakat:

       python3 tools/avatars/site-anim/site_video.py /tmp/czarny server/www/static/www

   Nadpisuje `video/czarny.mp4` i `img/czarny.webp` i wypisuje wartości `data-*`. Trzeba je przepisać do `#flyer`
   w `server/www/templates/www/home.html`, jeśli się zmieniły — także `?v=` za adresami filmu i plakatu: nowy film
   ma nowy adres, więc przeglądarka nie zagra starego z pamięci z nowym `data-loop`.

Ruch: obrót każdej kości w świecie względem spoczynku klipu, nałożony na spoczynek naszego awatara (oba szkielety
w T-pozie). Postawa stania pochodzi z klipu Waving, a barki są opuszczone o 6°, bo zwykłe „idle” ma je podniesione.
Gest „prezentuje” to celowanie ramieniem i przedramieniem z obrotem dłoni do góry. Kamera, światło i kolejność
odcinków są w `czarny.json`.

Pętla: każdy gest zaczyna się i kończy staniem, a ostatni odcinek to to samo stanie, co przed pierwszym gestem
(`loop_from`), więc powrót z końca filmu na początek pokazywania nie ma szwu — `sequence.py` przerywa render, gdy
postawy się nie zgadzają. Filmu nie sklejamy z kawałków obrazu: przenikanie dwóch różnych póz daje przeskok i ducha.
