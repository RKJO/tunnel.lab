# Czarny na made4.pl — film z ruchów Mixamo

Scenka w sekcji „Zobacz w 3D” (właściciel 2026-10-27): Czarny wchodzi po skosie przed czerwoną kartę biblioteki,
macha, pokazuje karty otwartą dłonią i zostaje (pętla gestów w `server/www/static/www/site.js`). To gotowy film,
nie żywe 3D — **po każdej zmianie awatara trzeba go wyrenderować od nowa**, inaczej strona pokazuje starego Czarnego.

Klipy Mixamo (Waving, walking, left turn 90, idle) leżą poza repo w `~/workspace/priv/awatary-src/mixamo/`
(inny katalog: zmienna `MIXAMO_DIR`). Surowych plików Mixamo nie rozdajemy, więc nie trafiają do repo.

1. Klatki z Blendera, dwa procesy naraz (~20 min na laptopie bez GPU):

       blender -b --factory-startup -P tools/avatars/site-anim/sequence.py -- tools/avatars/site-anim/czarny.json /tmp/czarny 1 170 &
       blender -b --factory-startup -P tools/avatars/site-anim/sequence.py -- tools/avatars/site-anim/czarny.json /tmp/czarny 171 339 &
       wait

2. Film „kolor u góry, maska u dołu” i plakat:

       python3 tools/avatars/site-anim/site_video.py /tmp/czarny server/www/static/www

   Nadpisuje `video/czarny.mp4` i `img/czarny.webp` i wypisuje wartości `data-*`. Trzeba je przepisać do `#flyer`
   w `server/www/templates/www/home.html`, jeśli się zmieniły.

Ruch: obrót każdej kości w świecie względem spoczynku klipu, nałożony na spoczynek naszego awatara (oba szkielety
w T-pozie). Postawa stania pochodzi z klipu Waving, a barki są opuszczone o 6°, bo zwykłe „idle” ma je podniesione.
Gest „prezentuje” to celowanie ramieniem i przedramieniem z obrotem dłoni do góry. Kamera, światło i kolejność
odcinków są w `czarny.json`.
