# Pozycja z filmu

Z filmu lotu w komorze i etykiety „czas → pozycja” powstaje **szkic** Pozycji i Toru do poprawienia w studiu.
Nic nie publikuje się samo. Plan: `docs/superpowers/plans/2026-10-31-analiza-wideo.md`, research i wybór narzędzi:
`docs/research-pozycje-z-wideo.md`, lista filmów: `docs/materialy-wideo-pozycje.md`.

**Prawa do filmów.** Filmy IBA, RealFly i innych zostają na tym komputerze: `work/` jest w `.gitignore`, do repo
nie trafiają ani filmy, ani klatki z nich. Studio czyta film z pliku lokalnego i niczego nie wysyła na serwer.

## Instalacja

Python 3.12, CPU wystarczy (bez GPU). Licencje: rtmlib Apache-2.0, onnxruntime MIT, OpenCV Apache-2.0,
yt-dlp Unlicense; bez SMPL i bez Ultralytics (AGPL).

    cd tools/pose-from-video
    python3 -m venv venv
    venv/bin/pip install -r requirements.txt

Modele rtmlib pobiera przy pierwszym uruchomieniu do `~/.cache/rtmlib`: YOLOX-m i RTMPose-m Halpe26 (ok. 150 MB)
oraz RTMW3D-x (369 MB, z `huggingface.co/Soykaf/RTMW3D-x`), który mówi, czy głowa jest bliżej kamery niż biodra.
ffmpeg nie jest potrzebny.

Wagi RTMW3D-x są opisane jako Apache-2.0 (kod MMPose też), ale model uczono między innymi na zbiorach
udostępnianych tylko do badań (Human3.6M w H3WB). Tu pracuje wyłącznie lokalnie i nie trafia do aplikacji;
przed zrobieniem z tego usługi dla klientów licencję trzeba sprawdzić osobno.

## Potok

    venv/bin/python fetch.py W_gkJxJ_eFM                     # → work/W_gkJxJ_eFM.mp4 (≤1080p, bez dźwięku)
    venv/bin/python detect.py work/W_gkJxJ_eFM.mp4 --step 5 \
        --chamber x0,y0,x1,y1 --sheet work/W_gkJxJ_eFM.jpg   # → work/W_gkJxJ_eFM.keypoints.json
    node draft.mjs work/W_gkJxJ_eFM.keypoints.json --poses work/catalog.json \
        --segments 7-17:back-neutral,18-29:back-up,30-38:back-down   # → .poses.json, .clips.json, .fits.json
    venv/bin/python report.py work/W_gkJxJ_eFM.mp4 work/W_gkJxJ_eFM.fits.json --out work/fit.jpg
    cd ../../server && .venv/bin/python manage.py import_poses ../tools/pose-from-video/work/W_gkJxJ_eFM.poses.json \
        --author rafal --draft                              # i import_clips … .clips.json --draft

`--chamber` to prostokąt komory w pikselach, odczytany raz z pierwszej klatki; liczą się tylko osoby z biodrami
w środku (odbicie w szybie, instruktor za szybą i widzowie odpadają). Bez niego cała klatka. `--sheet` zapisuje
arkusz 8 klatek ze szkieletem do obejrzenia.
Z osób w komorze wygrywa największa pewnie widziana (wynik co najmniej 0,3): w ujęciu z daleka detektor „widzi”
też osobę wielkości całej komory w jej ramie i szybach, z wynikiem ok. 0,2.

`--poses` to lista rekordów Pozycji (`npm run dump` albo katalog z bazy), etykiety odcinków to ich slugi.
Etykiety „czas → Pozycja” daje właściciel; dla RealFly wzięte z plansz w filmie.

`fetch.py` przyjmuje też pełny adres (np. rolkę z Instagrama) i `--out` z katalogiem.

## W studiu, bez terminala (tylko lokalnie)

Gdy studio działa z serwera deweloperskiego (`npm run dev`), zakładka „Wideo” robi cały potok sama:

1. Wklej link do jednego filmu (post albo rolka z Instagrama, film albo short z YouTube) i kliknij „Pobierz”,
   albo wybierz plik z dysku.
2. Ustaw film na początku lotu w jednej pozycji i kliknij „Początek odcinka”, na końcu „Koniec odcinka”.
   Pozycję odcinka wybierz z listy (domyślnie ta otwarta w studiu). Sekundy da się poprawić ręcznie.
   Kolejność zaznaczania nie ma znaczenia: szkic idzie w kolejności filmu.
3. „Zrób szkic”: wykrywanie liczy tylko sekundy z zaznaczonych odcinków (ok. 2 s na klatkę, 10 klatek na
   sekundę filmu), potem dopasowanie. Poprawka odcinka o sekundę kosztuje sekundę filmu, nie całość od nowa.
4. Różnice wobec suwaków jak przy wczytanym JSON-ie; przełącznik „Pozycje / Tor” wybiera szkic na odcinek albo
   lot co 0,1 s.
5. „Tor”: awatar leci obok filmu tak jak flyer na filmie, w czasie filmu. „Przenieś Tor do edycji” wstawia ten
   Tor do studia (jeden krok cofnięcia); poprawia się go i zapisuje w zakładce „Tor”. To samo robi wczytany
   plik `.clips.json`, także w zbudowanym studiu. Film i Tor mają jeden zegar, filmu: przyciski odtwarzania
   pod sceną (play, „Od początku”, tempo, pętla) i wybór punktu na osi czasu sterują filmem.

Pracuje `studio.mjs`, wtyczka serwera deweloperskiego Vite (`vite.config.js`). W zbudowanym studiu (made4.pl) nie
ma ani jej adresów, ani tych kontrolek: cudze filmy nie trafiają na serwer i serwer niczego nie pobiera.
Pomocnik odpowiada tylko temu komputerowi, tylko pod adresem `localhost` i tylko stronie studia, a linki przyjmuje
wyłącznie do pojedynczych filmów z Instagrama i YouTube. Pliki zostają w `work/studio/<id>/` i można je kasować.
Serwer deweloperski słucha w całej sieci (testy na telefonie) i podaje pliki projektu, więc wtyczka zamyka przed
siecią cały katalog `work/`: filmy i klatki odczyta tylko ten komputer. Pomocnik pracuje nad jednym filmem naraz;
nowy film przerywa wykrywanie poprzedniego.

Czego tu nie ma: prostokąta komory (`--chamber`), więc w kadrze z instruktorem albo widzami wygrywa największa
pewnie widziana osoba. Taki film trzeba policzyć z terminala. Odcinek daleko w długim filmie czeka na dojście do
niego (rolka: ok. 400 klatek na sekundę), a dopasowanie nie pokazuje postępu.

## Jak powstają kąty

Detektor daje 26 punktów (Halpe26): 17 punktów COCO oraz czubek głowy, szyję, palce i pięty. Punkty o pewności
poniżej 0,3 są pomijane, bo detektor zgaduje wtedy zasłoniętą część ciała.

Do każdej klatki dochodzi `z`: głębia 17 punktów COCO z modelu 3D (RTMW3D-x), w metrach do kamery od środka
bioder. Dopasowanie bierze z niej jedno: po której stronie bioder jest głowa. Z jednej kamery flyer lecący głową
do kamery i głową od kamery rysują ten sam obraz, a model 3D ten kierunek widzi. Pytamy go tylko wtedy, gdy
stawia głowę co najmniej 0,35 m przed biodrami albo za nimi (mediana z trzech klatek): takie odczyty były trafne
za każdym razem, słabsze mylą się. Głębi rąk i nóg z niego nie bierzemy, bo jest gorsza niż z dopasowania
(research 3.11). Stare pliki `keypoints.json` bez `z` liczą się jak dotąd.

Odcinek z jedną etykietą jest dopasowywany jako ciąg klatek (`fitSequence` w `fit.mjs`). Każda klatka liczy się
najpierw osobno. Mediana tych wyników wyznacza punkt startu, a potem każda klatka zaczyna od wyniku sąsiedniej
i płaci za odejście od niego. Bez tego ta sama stała pozycja wychodzi w sąsiednich klatkach o 40° inaczej, bo
z jednego ujęcia nie widać, czy kończyna idzie do kamery, czy od niej. Płaci też za obrót całego ciała o ponad
60° między sąsiednimi klatkami: flyer tak szybko się nie obraca, a cięcie w filmie i tak wygrywa.

Pewność stawu to pewność detektora dla punktów, które ten staw rusza, pomnożona przez zgodność wyniku ze
śledzenia z wynikiem tej samej klatki liczonej osobno (różnica 50° daje zero). `draft.mjs` przyjmuje stawy
o medianie pewności co najmniej 0,5. Pozostałe zostają z katalogu i są wypisane w `meta.unseen`. W Torze
decyzja zapada raz na odcinek, nie co waypoint. Zmiana mniejsza niż 3° wobec katalogu nie trafia do szkicu.

`yt-dlp` ostrzega o braku środowiska JS dla YouTube. Nie włączamy go, bo wymaga pobierania kodu solvera z GitHuba
w trakcie działania; format 1080p MP4 schodzi bez niego.

## Tor lotu z filmu

Każdy punkt Toru dostaje położenie bioder w komorze, kurs i pochylenie ciała (`path.mjs`), liczone z kamery,
którą dopasowanie znalazło dla klatki:

- w bok i w górę: przesunięcie bioder w kadrze podzielone przez skalę dopasowania (px na metr), więc od razu
  w metrach, bez wiedzy o obiektywie;
- do kamery i od niej: rozmiar sylwetki wobec mediany z filmu. To najsłabsza współrzędna;
- kurs: obrót dopasowanej kamery wokół pionu; reszta obrotu to pochylenie ciała wobec Pozycji z etykiety
  (`tune.body` punktu), w całości. Pochylenie wspólne wszystkim klatkom uznajemy za pochylenie kamery.
- ciało: punkt Toru co 0,1 s bierze kąty stawów z klatek wokół siebie (dzwon 0,07 s), ważone tym, jak pewnie
  detektor widział punkty danego stawu. Staw widziany słabo ciąży ku Pozycji z etykiety, widziany dobrze rusza
  się jak na filmie. W Torze nie ma bramki pewności (jest tylko w szkicach Pozycji).
- dziury: punkt Toru stoi tylko tam, gdzie jest klatka. Gdy detektor zgubi flyera, player leci przez dziurę od
  ostatniego punktu przed nią do pierwszego za nią. Tor bierze też klatki widziane słabiej (wynik 0,3–0,5;
  szkice Pozycji nadal od 0,5), a klatkę, która leży ponad 0,8 m od sąsiednich, pomija: to źle złożony szkielet.

Film nie mówi, gdzie stała kamera, więc przyjmujemy (`FILM_CAMERA` w `src/scene/dimensions.js`): stoi nieruchomo
po stronie widowni, 4,2 m od osi komory (`--camera-distance`), a środkowe położenie flyera z zaznaczonych
odcinków to oś komory na wysokości lotu. Lot przez całą wysokość komory jest podnoszony tak, żeby nie schodził
pod siatkę. Tor zostaje taki jak na filmie: biodra nie wychodzą za szybę ani ciało pod siatkę, ale sufit lotu
studia (4,5 m) go nie przycina, bo prawdziwe komory bywają wyższe.

Miara „czy awatar pokrywa się z filmem” (research 3.10): awatar z Toru rzutowany z powrotem założoną kamerą
na wykryte punkty każdej klatki, w centymetrach przy flyerze. Render z ruchem ciała: 5 cm, rolka z bliska
13 cm, rolka z całą komorą 11 cm (wcześniej 12, 28 i 58 cm). Z innej strony niż kamera filmu ręce i nogi
bywają na złej głębokości: jedna kamera jej nie widzi.

Zmierzone (research 3.9): rig lecący po okręgu z pełnym obrotem przed kamerą z perspektywą wraca z błędem
położenia 5–7 cm (głębia do 0,2 m) i kursu 1–2°; na renderach playera z prawdziwym detektorem kurs myli się
o 2–3° w pozycjach pionowych i 6–7° na brzuchu i plecach.

Czego to nie umie: kamery, która się rusza albo przybliża (położenie w kadrze przestaje znaczyć położenie
w komorze) i cięć między ujęciami w jednym szkicu. Etykiety odcinków są nadal ręczne.

Gdy flyer leci prosto na kamerę albo od niej, o kierunku rozstrzyga głębia głowy z modelu 3D. Na rolce z bliska
awatar leżał tyłem do kamery w 15 z 37 klatek zbliżenia, teraz w żadnej. Gdy model nie jest pewny (flyer mały
w kadrze, ciało w poprzek widoku), zostaje samo dopasowanie i odwrócenie nadal może się zdarzyć; trzyma je
wtedy tylko ciągłość z sąsiednimi klatkami.

## Testy

    venv/bin/python -m unittest test_detect.py
    node --test fit.test.mjs path.test.mjs draft.test.mjs studio.test.mjs

## Wyniki próbne (CPU, 2026-10-31)

| film | klatki | pewność ≥ 0,5 | czas |
|---|---|---|---|
| RealFly „Back fly up/down” (W_gkJxJ_eFM), 5–40 s | 176 | 96 % | 1,4 s/klatkę (4 obroty) |
| to samo, 4–45 s | 206 | 89 % | spadek po 40 s to plansza „TRAIN” i ujęcie od dołu |
| hero-zawody (montaż 720×1280, cała klatka), tylko obraz prosty | 69 | 51 % | |
| to samo, 4 obroty | 69 | 59 % | 5–10 s (głową w dół): 43 % → 67 %; 8,0 s: 0,39 → 0,62 przy obrocie 180° |

Obroty pomagają głównie przy pozycjach głową w dół i na boku. Bez `--chamber` wygrywa największa osoba w kadrze,
więc w montażu z widownią i ujęciami przy drzwiach prostokąt komory jest konieczny.

## Pętla zamknięta

    ORIGIN=http://localhost:5185 AVATAR=tunnel-red node loop-check.mjs --out work/loop-red --orbit 24   # render → detect → fit
    node loop-check.mjs --out work/loop-red --orbit 24 --reuse                                          # tylko ponowne dopasowanie

Znana Pozycja z dwoma zmienionymi kątami jest renderowana w playerze, wykrywana i dopasowywana z powrotem.
`--orbit 24` dodaje 24 ujęcia tej samej Pozycji z kamerą obracaną dookoła, czytane jak film próbkowany co 0,1 s:
porównuje klatki liczone osobno z `fitSequence`.

Wyniki z 31.10 i decyzja D2 są w `docs/research-pozycje-z-wideo.md`, sekcja 3.6, przegląd z 10.11 w 3.7,
a pomiary po zmianach z 10.11 w 3.8. W skrócie (obrót, 2 awatary × 4 Pozycje × 2 wzorce, 376 klatek,
kąty kończyn i głowa „góra-dół”):

| | klatki osobno | w czasie |
|---|---|---|
| błąd kąta ponad 30° | 11 % | 4 % |
| skok ponad 20° między sąsiednimi klatkami | 21 % | 2 % |
| mediana błędu | 10° | 7° |
