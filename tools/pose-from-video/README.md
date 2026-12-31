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
Do filmów z kilku kamer trzeba jeszcze kompilatora C (Ubuntu: `sudo apt install gcc`, macOS:
`xcode-select --install`): `manikin/model.c` kompiluje się sam przy pierwszym użyciu.

ffmpeg jest potrzebny tylko do wycinka z długiego filmu i do dwóch widoków obok siebie: `sudo apt install ffmpeg`.
(Statyczny ffmpeg z pip, `imageio-ffmpeg`, pada przy czytaniu z sieci, dlatego systemowy.)

Wagi RTMW3D-x są opisane jako Apache-2.0 (kod MMPose też), ale model uczono między innymi na zbiorach
udostępnianych tylko do badań (Human3.6M w H3WB). Tu pracuje wyłącznie lokalnie i nie trafia do aplikacji;
przed zrobieniem z tego usługi dla klientów licencję trzeba sprawdzić osobno.

## Potok

    venv/bin/python fetch.py W_gkJxJ_eFM                     # → work/W_gkJxJ_eFM.mp4 (≤1080p, bez dźwięku)
    venv/bin/python detect.py work/W_gkJxJ_eFM.mp4 --step 5 \
        --chamber x0,y0,x1,y1 --sheet work/W_gkJxJ_eFM.jpg   # → work/W_gkJxJ_eFM.keypoints.json
    venv/bin/python camera.py work/W_gkJxJ_eFM.mp4 --step 5  # → work/W_gkJxJ_eFM.camera.json (kamera filmu)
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

`camera.py` czyta z filmu jego kamerę (niżej „Kamera filmu”) i musi próbkować te same klatki co `detect.py`
(to samo `--step` albo `--rate` i `--ranges`). `draft.mjs` bierze plik `.camera.json` leżący obok
`.keypoints.json` sam albo wskazany przez `--camera`; bez niego liczy jak dotąd.

## Aplikacja (`npm run wideo`)

`npm run wideo` otwiera na tym komputerze stronę `http://127.0.0.1:5190/wideo.html` z całym potokiem; za pierwszym
razem zakłada też środowisko narzędzia (`venv`, `requirements.txt`). Zakładka „Wideo” w studiu (`npm run dev`, made4.pl)
szkiców z filmu już nie robi: wczytuje gotowy JSON, pokazuje różnice, Tor obok filmu i zapisuje go do biblioteki.

1. „Kolejka” (szuflada z lewej, przycisk „Kolejka · N” w nagłówku): wklej link do jednego filmu (post albo rolka
   z Instagrama, film albo short z YouTube) i kliknij „Dodaj”, albo „Plik…” z dysku. Filmów może być wiele:
   szkice liczą się po kolei, jeden naraz, a nowy film niczego nie przerywa. Klik w nazwę filmu stawia go na
   scenie razem z jego odcinkami i szkicem.
   Z długiego filmu (transmisja z zawodów) wpisz „od” i „do” (np. 3:56:10 i 3:56:38, najwyżej 10 minut): pobiera się
   tylko ten wycinek. „Dwa widoki obok siebie” tnie kadr na pół: w kolejce pojawiają się dwa filmy, `… .lewy`
   i `… .prawy`, każdy ze swoimi odcinkami i szkicem.
2. Ustaw film na początku lotu w jednej pozycji i kliknij „Początek odcinka”, na końcu „Koniec odcinka”.
   Pozycję odcinka wybierz z listy (katalog z produkcji, `/local/video/poses`, z kopią na dysku na czas bez sieci).
   Końce odcinka przeciągasz też na osi pod filmem (albo strzałkami), a sekundy da się wpisać. Kolejność zaznaczania nie ma znaczenia: szkic idzie w kolejności filmu.
3. Flyer. Bez wskazania szkic śledzi największą pewnie widzianą osobę. Gdy w kadrze jest instruktor albo widz,
   zatrzymaj film w odcinku, kliknij „Wskaż flyera” i kliknij flyera na filmie (Esc anuluje, „Wyczyść” wraca do
   wyboru domyślnego). Do pomocnika idzie chwila filmu i punkt w pikselach filmu; pomocnik bierze osobę pod
   kliknięciem i prowadzi ją przez wszystkie klatki (`pick.mjs`). Wskazanie idzie razem z „Zrób szkic”. Nie liczy
   wykrywania od nowa, ale tryb dokładny zaczyna wtedy od początku. Gdy szkic jest gotowy, na filmie stoi biała
   sylwetka osoby, którą szkic śledzi, a w chwili kliknięcia czerwony znacznik.
4. „Zrób szkic” wstawia film do kolejki. Najpierw powstaje **szkic szybki**: wykrywanie (tylko sekundy
   z zaznaczonych odcinków, 10 klatek na sekundę filmu), odczyt kamery filmu (raz od pierwszego do ostatniego
   odcinka) i dopasowanie. Służy do sprawdzenia odcinków i flyera, zanim pójdą godziny liczenia. Potem w tle
   liczy się SAM 3D Body i **szkic dokładny**, który sam podmienia szybki; do tego czasu szkic jest podpisany
   „szkic szybki, dokładny w toku”. Bez zainstalowanego SAM (`body3d-setup.sh`, niżej) zlecenie kończy na szkicu
   szybkim. Poprawka odcinka o sekundę kosztuje sekundę filmu, nie całość od nowa.
5. Kolejka pokazuje przy każdym filmie etap, procent i „zostało ok. N min” (z tempa ostatnich dziesięciu klatek);
   liczący się film i jego postęp widać też na przycisku zamkniętej szuflady. Czekające filmy da się przestawić
   (↑ ↓), a każdy w kolejce anulować (×). Zlecenia żyją na dysku (`work/studio/<id>/job.json`): zamknięcie karty
   niczego nie przerywa, strona otwarta ponownie pokazuje tę samą kolejkę, a po zatrzymaniu i ponownym
   `npm run wideo` niedokończone zlecenia wracają do kolejki i nie liczą gotowych klatek drugi raz.
   Nieudane zlecenie mówi, co zrobić dalej, a „Ponów” liczy je jeszcze raz z tymi samymi ustawieniami.
   „Powiadom mnie, gdy szkic będzie gotowy” włącza powiadomienie przeglądarki na koniec zlecenia; działa, gdy
   karta jest otwarta.
6. Gotowy szkic porównujesz z filmem w trzech widokach: **Linia** (wspólny kadr, po lewej film, po prawej awatar;
   linię przeciągasz myszą, dotykiem albo strzałkami), **Obok** i **Nałożone**. „Pozycje / Tor” wybiera szkic na
   odcinek albo lot co 0,1 s. Linia i Nałożone działają dla Toru z kamerą filmu (starszy szkic bez niej trzeba
   policzyć jeszcze raz): scena patrzy przez tę kamerę, więc tam, gdzie awatar i flyer się rozchodzą, Tor nie
   zgadza się z filmem.
7. Oś pod filmem pokazuje klatki, odcinki i pewność najsłabszego stawu (żółta poniżej 0,5), a obok zegara jego
   nazwę. Pliki szkicu (`.poses.json`, `.clips.json`, `.fits.json`) leżą w `work/studio/<id>/`.
8. „Rolka 9:16” nagrywa cały szkic w widoku, który stoi na ekranie (linia tam, gdzie ją zostawisz), z podpisem
   i znakiem Made4: 1080×1920, MP4 bez dźwięku. Składa ją przeglądarka na tym komputerze, plik nigdzie nie idzie.
9. **Wgrywanie na produkcję.** W bloku „Wgrywanie na produkcję” wybierasz, jako co wgrać szkic (Tor, Figura,
   Sekwencja albo nie wgrywaj) i pod jaką nazwą (pusta = nazwa filmu). Po ostatnim szkicu (dokładnym, a bez SAM
   szybkim) pomocnik wgrywa go sam, także przy zamkniętej karcie; „Wgraj teraz” wysyła bieżący szkic od razu.
   Rekordy wchodzą jako nieopublikowane szkice konta narzędzia; publikujesz je w studiu. Wgrywanie tylko dodaje:
   gdy konto ma już rekord o tej nazwie, nowy dostaje „· 2”, „· 3”… Nieudane wgranie zostawia szkic i powód,
   a „Ponów” próbuje jeszcze raz. Bez klucza szkic zostaje na tym komputerze (albo wczytujesz go w studiu
   przez „Wczytaj analizę (JSON)”).

**Klucz narzędzia.** Konto `szkice-z-filmu` (zwykły instruktor, nie admin) zakłada się samo przy wdrożeniu; w Uprawnienia →
Tokens utwórz dla niego klucz i wpisz do pliku środowiska w katalogu repo `WIDEO_API_URL=https://app.made4.pl`
oraz `WIDEO_API_TOKEN=<klucz>`. Klucz konta admina albo redaktora aplikacja odrzuca, zanim cokolwiek wyśle.

Pracuje `studio.mjs`, wtyczka Vite z osobnej konfiguracji (`vite.wideo.config.js`), słuchająca tylko na `127.0.0.1`.
`npm run build` nie zawiera ani jej adresów, ani tej strony: cudze filmy nie trafiają na serwer i serwer niczego
nie pobiera. Pomocnik odpowiada tylko temu komputerowi i tylko pod adresem `localhost`/`127.0.0.1`, a linki
przyjmuje wyłącznie do pojedynczych filmów z Instagrama i YouTube. Pliki zostają w `work/studio/<id>/` i można je
kasować: lista nie ma przycisku „Usuń”, więc zlecenie znika z niej po zatrzymaniu `npm run wideo` i skasowaniu
jego katalogu. Brak SAM 3D Body albo klucza produkcji (`WIDEO_API_TOKEN`) aplikacja pokazuje w nagłówku i w szufladzie.

Czego tu jeszcze nie ma: wgrywania szkicu na produkcję. Odcinek daleko w długim filmie czeka na dojście do niego
(rolka: ok. 400 klatek na sekundę), a dopasowanie nie pokazuje postępu. Wskazany flyer jest prowadzony po
najbliższych biodrach między klatkami: dwie osoby, które się mijają albo trzymają, mogą się zamienić.

### Czas liczenia

Na tym laptopie (i7-1185G7, bez GPU): wykrywanie ok. 2 s na klatkę, kamera filmu ok. 0,15 s na klatkę, SAM 3D Body
ok. 19 s na klatkę. Tryb dokładny liczy domyślnie każdą klatkę z wykrywania (10 na sekundę filmu), czyli ok. 3 min
na sekundę filmu: 15 s lotu to ok. 50 min, 60 s ok. 3 h. „Szybciej: SAM co trzecią klatkę” skraca to trzykrotnie
(ok. 1 min na sekundę filmu). Na spokojnym filmie szkic wychodzi wtedy podobny; na filmie z szybkimi obrotami
każda klatka usuwa przewroty dopasowania, których co trzecia nie usuwa (research 3.18), stąd domyślnie każda.

### Lepszy komputer

Dokładność jednej klatki nie zależy od sprzętu (ten sam model). Karta NVIDIA od ok. 12 GB pamięci skróciłaby
liczenie szacunkowo 20–50 razy (niezmierzone), co pozwoliłoby liczyć cały film bez zaznaczania odcinków. Do zmiany
są dwa miejsca: torch z CUDA zamiast wersji na CPU w `body3d-setup.sh` oraz wybór urządzenia w `body3d.py`
(dziś wpisane `cpu`, a wywołania `cuda` w kodzie Meta są tam zawrócone na CPU).

## Stała kamera (`npm run wideo:stala`)

Osobna droga dla kamery, która stoi zawsze w tym samym miejscu (FlySpot Centreline, telefon na statywie): cały
trening wchodzi jednym plikiem i nic się nie zaznacza ręcznie. W komorze jest jedna osoba i po każdej figurze
wychodzi do drzwi, a kamera jest raz zmierzona.

    npm run wideo:stala -- ~/filmy/trening.mp4 --camera flyspot-centreline
    npm run wideo:stala -- centreline.mp4 ring.mp4 sideline.mp4 --camera flyspot-centreline,flyspot-ring,flyspot-sideline
    npm run wideo:stala -- trening.mp4 --camera flyspot-centreline --figures S-1,S-2,S-5   # co było latane, po kolei

**Lepiej z dwóch albo trzech kamer naraz** (druga linia, opis niżej): jedna kamera zgaduje odległość z wielkości
sylwetki, kilka ją mierzy, i dopiero one wiedzą, gdzie flyer ma przód.

1. **Cięcie na loty** (`flights.py`). Mediana 51 klatek daje pustą komorę, a to, co się od niej różni, to flyer.
   Lot trwa, dopóki sylwetka jest poza drzwiami; koniec to co najmniej 1,2 s przy drzwiach albo poza kadrem.
   Z każdej strony dochodzą 2 s, bo z boku drzwi zasłaniają w kadrze miejsce, w którym figura się zaczyna.
2. **Punkty ciała** (`detect.py --flyer`). RTMPose czyta flyera w pudełku jego sylwetki. Detektor osób (YOLOX) nie
   jest wtedy używany, więc nie ma czego przeoczyć ani pomylić z odbiciem w szybie.
3. **Kilka kamer** (`join.mjs`, potem `manikin/`). Punkty z filmów łączą się w przestrzeni, a wokół nich na wszystkie filmy
   naraz kładziony jest cały manekin. Opisy niżej.
4. **Szkic** (`draft.mjs --camera cameras/<kamera>.json`). Kamera jest zmierzona, więc niczego się nie zakłada: Tor
   leży w osiach komory tam, gdzie flyer był na filmie. Każda klatka jest liczona tak, jakby kamera obróciła się na
   flyera. Pozycja wyjściowa to `sit-neutral` albo `head-down-neutral`, zależnie od tego, jak tułów leci przez
   większość lotu (`--pose <slug>` narzuca inną), jedna na cały Tor.
5. **Uproszczenie** (`simplify.mjs`). Z punktu co 0,1 s zostaje tyle, ile trzeba, żeby awatar nie odszedł od pełnego
   Toru dalej niż o 13 cm i 24°, a dłonie i stopy o 30 cm (`--full` zostawia wszystkie).
6. **Figura** (`facing.mjs`). Przy każdym locie narzędzie wypisuje, co wyszło, np. `HD inface | HD outface | HD inface`.
   Z `--figures` porównuje to z przepisami i mówi, w których sekundach szkic leci inaczej niż figura, a przy kilku kamerach
   wycina z lotu samą figurę, bez drogi od drzwi i do drzwi. Opis niżej.

Wszystko zostaje na tym komputerze, w `work/stala/<film>/`. Z `--figures` Tor ma w nazwie swoją figurę, np. „S-4 Head-up
Switching Snake”. Narzędzie niczego nie wysyła i nie publikuje.

**Szkice (`…-1.clips.json`, `…-2.clips.json`, …) trafiają do bazy** na półkę „Szkice z filmu” (studio, zakładka Tory) jedną z dwóch
dróg. Są nieopublikowane i należą do osobnego konta, więc poprawiony szkic zapisuje się jako własny Tor, a oryginał zostaje.

- **Z pliku:** studio, zakładka „Wideo”, „Wczytaj analizę (JSON)”. Szkic zapisuje się od razu po wczytaniu.
- **Paczką** (praca w chmurze, z telefonu): `npm run wgraj -- tools/pose-from-video/work/stala/<film> --plik paczka.json` składa jeden plik,
  który właściciel wgrywa z telefonu (Start, „Szkice i uwagi”), a z kluczem `WIDEO_API_TOKEN` to samo polecenie bez `--plik` wysyła go od razu.
  Najpierw `--sprawdz`. Drugi raz to samo `id` to nowa wersja tego samego szkicu, więc `id` zawiera odcisk filmu. Bez PR-a i wdrożenia.

- `flights.jpg`: jedno zdjęcie na lot z flyerem co 0,4 s, do sprawdzenia cięcia jednym spojrzeniem.
- `kamera.svg`: komora narysowana na tle filmu. Gdy linie nie trafiają w prawdziwe, kamera stoi inaczej niż przy
  kalibracji. O przechyle ponad 1,5° narzędzie mówi samo.
- `flights.json`: źle ucięty lot poprawia się w polu `flights` (sekundy) i puszcza polecenie jeszcze raz. Kroki,
  które już są, nie liczą się drugi raz; `--again` zaczyna od zera.

Opcje: `--height 1.78` to wzrost flyera (przy jednej kamerze odległość wynika z tego, jak duży się wydaje; kilka kamer
mierzy go samo), `--rate` to klatki na sekundę filmu (domyślnie 12,5), `--whole` zostawia cały lot od drzwi do drzwi także
wtedy, gdy figura jest znana, `--points` pomija manekina (minuta zamiast kilkudziesięciu, ale przód i ręce są wtedy zgadywane),
`--detector blaze` czyta ciało modelem BlazePose tam, gdzie nie da się pobrać wag RTMPose (`blaze.py`), `--sam` puszcza przed
dopasowaniem SAM 3D Body (godziny, tylko przy jednym filmie).

### Nowy film krok po kroku

1. **Nagranie.** Ten sam lot z Centreline, Ringu i Sideline, w komorze jedna osoba, po każdej figurze zejście do drzwi. Zapisz,
   co było latane i w jakiej kolejności; zdjęcie tablicy wystarczy. Do Verticali potrzebne są Centreline i Sideline: Ring
   widzi flyera tylko do ok. 2,3 m, a Vertical idzie nad Ring.
2. **Polecenie** z trzema filmami i `--figures V-1,V-3,…`. Kody są jak w FAI, po kolei, po jednym na lot.
3. **Kontrola, zanim szkic pójdzie dalej.** Tyle lotów, ile figur (`flights.jpg`). Linie komory na swoim miejscu
   (`kamera.svg`). Przy każdym locie „jak w V-3”; gdzie jest „uwaga”, trzeba obejrzeć film w podanych sekundach, bo mógł się
   pomylić odczyt albo flyer. Potem szkic obok filmu, zwłaszcza ręce i piruety: w studiu albo jako jeden film (`beside.mjs`,
   niżej).
4. **Oddanie.** Szkice zostają nieopublikowane, a filmy na tym komputerze.

### Kilka kamer naraz (`join.mjs`)

Ten sam lot z dwóch albo trzech zmierzonych kamer. Pierwszy film jest główny: jego kamerą studio patrzy na Tor i na nim
film jest cięty na loty. Najlepiej Centreline, bo widzi całą komorę; Ring i Sideline gubią flyera, gdy jest wysoko albo
przy samej szybie. Pozostałe filmy leżą w `kamery/<kamera>/` i są czytane także 2 s przed każdym lotem i po nim.

1. **Zgranie w czasie** (`syncOf`). Filmy nie muszą zacząć się razem ani liczyć sekund tak samo (trzy pliki FlySpot
   z jednego lotu mają w nagłówkach 25,06, 25,05 i 24,86 klatki na sekundę). Szukana jest chwila, w której linie wzroku
   do bioder, barków i głowy przechodzą najbliżej siebie: najpierw osobno co 6 s lotu, potem jedna prosta na cały film.
   Filmy z różnych lotów albo kamera stojąca inaczej niż w kalibracji kończą się błędem, nie szkicem.
2. **Ciało w przestrzeni** (`joinFilms`). Każdy punkt leży tam, gdzie przecinają się linie wzroku; bliższa kamera waży
   więcej, a linię, która psuje pozostałe, się odrzuca. Strony ciała (lewa, prawa) są uzgadniane dla całego lotu, bo
   detektor myli je w pojedynczych filmach. Kolano albo dłoń widoczne z jednej kamery stają na jej linii w odległości
   równej długości kości. Tułów odczytany do góry nogami na mniej niż ok. pół sekundy znika: nikt nie obraca się przez
   głowę tam i z powrotem tak szybko.
3. **Wzrost** wychodzi z długości kończyn, a lot zaczyna się i kończy, gdy tułów jest 0,9 m od drzwi (`awayFromDoor`).
4. **Szkic** (`draft.mjs`) dostaje punkty z głębią (`points` w pliku punktów), więc nie zgaduje odległości. Obrót ciała
   czyta z barków i bioder (`torsoTurn`) i nie próbuje odbicia lewo–prawo, a kręgosłup płaci za cały swój skręt. Przedtem
   dopasowanie szukało obrotu samo: na ciałach o znanym obrocie co dziesiąta klatka miała klatkę piersiową ponad 65° obok
   (teraz 7°), a na filmach z 23.12 biodra zostawały przez całe sekundy 50–90° za klatką.

### Manekin (`manikin/`)

Ciało złożone z pojedynczych punktów obraca się tyłem do przodu, gubi ręce na tle ciemnego kombinezonu i bierze białe buty
za biały kask. Dlatego na wszystkie filmy naraz kładziony jest cały manekin z walców, z kulą kasku, i przesuwany, aż pokryje
to, co widać. **Nie zna figur**: co flyer leciał, wychodzi z samych filmów.

    python -m manikin work/stala/film/manikin.json     # robi to samo wideo:stala; plik zadania opisuje run.py

1. **Wycinki** (`cuts.py`). Z każdego filmu kwadrat 2,4 m wokół flyera i ta sama pusta komora za nim.
2. **Gdzie był** (`search.py`). Kolory kombinezonu, butów i kasku narzędzie zna z filmów. W każdej chwili próbuje ciała
   z punktów detektora i ciała położonego wzdłuż samych sylwetek, we wszystkie strony, także do góry nogami, i prowadzi kilka
   najlepszych przez cały lot do przodu i do tyłu. Wygrywa najtańsza droga, więc pojedyncza zła klatka niczego nie przestawia.
3. **Co się nie zgadza** (`clock.py`, `run.py`). Tak znalezione ciało mówi lepiej niż detektor, jak zgrać filmy (linie wzroku
   do kasku), ile flyer ma wzrostu i którędy leciał. Gdy wychodzi co innego niż na początku (ponad 30 ms, 3 % albo pół metra),
   wszystko jest wycinane i szukane drugi raz.
4. **Drugie czytanie** (`again.py`). Detektor uczył się na ludziach, którzy stoją. Teraz wiadomo, gdzie flyer jest i którędy do
   góry, więc każda klatka jest czytana jeszcze raz obrócona tak, żeby stał: stąd jego lewa strona, nos i uszy.
5. **Gdzie ma przód** (`facing.py`). Cztery świadectwa: w którą stronę gną się kolana i stopy, którą stronę detektor nazwał
   lewą, gdzie zobaczył nos i uszy, i jak wygląda kask. Wygląd kasku (szyba, wzór) narzędzie poznaje z tych samych filmów,
   osobno głową w górę i w dół, a żaden lot nie uczy mapy, którą sam jest czytany. Klatka piersiowa i twarz są ustalane
   razem dla całego lotu.
6. **Ręce i nogi** (`search.py`). Każdy sposób trzymania rąk i nóg jest rysowany i znowu wybiera cały lot. Rozmyta ręka
   w szybkim ruchu liczy się jako ręka, a nie jako puste powietrze.

Rysowanie i szukanie są w C (`model.c`). Osiem lotów po 7–14 s z trzech kamer to 40–70 minut pracy jednego rdzenia, więc
komputer z ośmioma rdzeniami liczy to kilka razy krócej niż dwurdzeniowy. Wynik (`manikin.keypoints.json`) ma ten sam kształt
co złączone punkty, a drugie uruchomienie tego samego polecenia go nie liczy. Bez kompilatora albo przy błędzie `wideo:stala`
mówi o tym i robi szkice z samych punktów. `MANIKIN_KEEP=folder` zostawia pliki wszystkich kroków, gdy trzeba szukać, co
poszło źle.

### Figura w szkicu, inface i outface (`facing.mjs`)

Pierwsza rzecz do sprawdzenia. Ciało odczytane tyłem do przodu leży na filmie prawie tak samo dobrze jak właściwe, a jest to
inna figura.

    node facing.mjs work/stala/film/film-4.clips.json --figure S-4

**Snake i Mixer** są opisane carvami: głową w dół (HD) albo w górę (HU), twarzą do osi (inface) albo do szyby (outface). Nowy
carve zaczyna się tam, gdzie środek tułowia przeszedł bliżej niż 0,33 m od osi, gdzie flyer minął środek bliżej niż 0,5 m
i poleciał wokół osi w drugą stronę (co najmniej 60°) albo gdzie leci dalej drugą stroną do góry (Mixed Circles). Liczy się
mediana z miejsc szerszych niż 0,7 m od osi, bo przy środku flyer się obraca. **Vertical** jest opisany przelotami nad
Ringiem i pod nim: nad nim piruet (180, 360) i czy leci przez Centreline, pod nim, czy przechodzi brzuchem, plecami czy pętlą.

Wzory są z przepisów FAI Solo Speed 2025 (Annex A): S-1…S-8, V-1…V-8, M-1…M-9. Z Mixera porównywana jest jego własna część,
bez wejścia i przejścia, które zależą od sąsiednich figur. Figura jest szukana w środku lotu. Jej pierwszy carve liczy się od
miejsca, w którym flyer zaczyna lecieć wokół osi, a ostatni do chwili, w której przestaje lecieć tak, jak każe figura (po co
najmniej 1,7 m): potem wznosi się i odwraca do drzwi. Dzięki temu szkic można uciąć do samej figury, z zapasem 0,3–0,5 s
(Mixer 1,2–1,5 s). Gdy figury nie widać, zostaje cały lot. **To jest kontrola, nie poprawka**: ciała w szkicu nie zmienia, bo
flyer też czasem leci inaczej, niż miał.

### Film i szkic obok siebie (`beside.mjs`)

    npm run wideo:obok -- tools/pose-from-video/work/stala/film        # → szkice-obok-filmu.mp4 w tym folderze

Wszystkie loty po kolei w połowie prędkości: po lewej film z głównej kamery i flyer z bliska z drugiej, po prawej szkic
widziany z tych samych dwóch miejsc i komora z góry ze strzałką, gdzie patrzy klatka piersiowa (zielona inface, pomarańczowa
outface). Do obejrzenia szkiców bez studia. Potrzebuje przeglądarki Playwrighta (`npx playwright install chromium` albo
`CHROME=/ścieżka/do/chrome`) i ffmpeg. `--flights 1,3` bierze wybrane loty, `--second` narzuca drugą kamerę, `--speed 1` pełną
prędkość. Awatar ma 1,8 m, więc przy niższym flyerze jest na zbliżeniu większy od niego.

### Wejście z drzwi (`entrance.mjs`, `entrance.py`)

    npm run wideo:wejscia -- tools/pose-from-video/work/stala/film [--out server/library/film-drafts/<data>-wejscia]

Szkice figur są ucięte do samej figury, więc wejście powstaje osobno, z folderu po `wideo:stala` (co najmniej dwie kamery):

1. `steps` znajduje chwilę, w której flyer wyszedł z drzwi i już nie wrócił (wcześniej czeka w nich i się wychyla).
2. Manekin liczy ten kawałek jeszcze raz, od 0,85 s przed wyjściem. Dostaje otwór drzwi (`door`), bo inaczej szyba wypychałaby go do komory.
3. `entrance.py` kładzie wejścia tego samego rodzaju (głową w dół albo w górę na końcu) jedno na drugim: każde może zacząć się później i lecieć
   trochę szybciej. W każdej chwili zostaje środek z nich. Przelot, który leży dalej niż 25 cm od środka, jest pomijany.
4. Powstaje Tor od chwili, gdy flyer stoi w drzwiach, do pierwszego rogu Snake'a, i Pozycja w drzwiach (`.poses.json`), w której Tor się zaczyna.

Osiem lotów z 23.12: 9 minut na dwóch rdzeniach. Cztery wejścia do head down leżą o 12–19 cm od swojego środka (średnio na punkt ciała,
razem z rękami), do head up 10–23 cm.

### Wzorcowa linia Snake'a (`src/anim/reference.js`)

Szkic mówi, jak flyer poleciał, a wzorzec, jak ta figura ma wyglądać: ta sama linia co na rysunku w przepisach (FAI Solo Speed
2026, Annex A1), z ułożeniem ciała ze szkicu. W studiu robi to zakładka „Tor” przy każdym Torze, który leci
Snake'a. Suwak „Szerokość linii” ją zwęża, a pod nim są metry, sekundy i miejsce, w którym najpierw robi się bust.

- **Z góry wszystkie osiem Snake'ów to jedna droga** (lustro jest zabronione): Start Sideline, róg po stronie drzwi, przez środek,
  dwa rogi przy drugiej Sideline z długim łukiem po stronie drzwi, jeszcze raz przez środek i ostatni róg.
- **Wzorzec jest jeden** (`PATTERN`): biodra 1,2 m od osi, 1,6 m nad siatką, 5 s od pierwszej linii do ostatniej. Promień jest taki, żeby
  całe ciało w każdym z ośmiu szkiców mieściło się przy szybie bez odsuwania się w pojedynczych miejscach.
- **Ciało** jest ze szkicu, miejsce po miejscu: w rogu 2 takie, jakie flyer miał w rogu 2. Zwrot względem osi zostaje, jaki był.
- **Węziej** to ta sama linia w tym samym tempie, więc krótsza droga to krótszy czas.
- **Bust** liczy się z całego ciała, tak jak w przepisach: „completely cross each Sideline and Centreline”. Miejsca w szkicu są
  dokładne do ok. 10–15 cm, więc granica jest wskazówką, a nie wyrokiem.

Wzorce na półkę szkiców, po jednym pliku na lot (`--width 0.7` robi od razu węższe):

    node scripts/wzorzec.mjs <szkice.clips.json…> --out server/library/film-drafts/<data>-wzorce-snake

### Kalibracja kamery (`calibrate.mjs`)

Raz na kamerę. Kto ją przestawi, obróci albo zmieni zoom, mierzy ją jeszcze raz.

    npm run wideo:stala -- film.mp4 --background-only              # → work/stala/film/background.png, pusta komora
    node calibrate.mjs cameras/telefon.marks.json --picture work/stala/film/background.png   # → cameras/telefon.json

Plik znaczników to piksele miejsc komory odczytane z tego zdjęcia i ich nazwy (`net` to brzeg siatki, `start-line`
zielona linia, `start-ring` środek Ringu, `seam` dowolny słupek; pełna lista w `PLACES`). Zdjęcie do repo nie trafia,
znaczniki tak. Wystarczy ok. 20 znaczników rozrzuconych po całym kadrze, na bliższej i dalszej ścianie.

**Zmierz taśmą odległość obiektywu od osi komory i wysokość nad siatką** i wpisz je w `measured`. Same znaczniki słabo
odróżniają kamerę bliską z szerokim kątem od dalekiej z wąskim. Na sztucznych znacznikach trafionych co do ok. 1 px
położenie wychodziło 3–13 cm od prawdziwego dla kamery z boku, 5–48 cm dla telefonu przy szybie i 0,3–2,3 m dla kamery
z góry; z taśmą (dokładność 2 cm) 1–7 cm dla każdej z nich.

Gdy słupki komory po kalibracji nadal są na podglądzie wygięte, obiektyw to rybie oko: `"lens": "fisheye"` w pliku
znaczników (model kątowy OpenCV, do czterech liczb dystorsji). Kamery FlySpot takie są; jako zwykłe zostawiały na
prostych krawędziach dziesiątki pikseli.

Wynik (`cameras/<kamera>.json`) to położenie i obrót w osiach komory, ogniskowa, środek i dystorsja obiektywu oraz błąd
znaczników. Niepewną kamerę `calibrate.mjs` i każde późniejsze użycie opisują słowami.

**Kamery FlySpot Warszawa** (filmy z 23.12.2026, pusta komora z mediany klatek):

| kamera | gdzie stoi | znaczniki | błąd |
|---|---|---|---|
| `flyspot-centreline` | przed szybą, 5,6 m od osi, 2,5 m nad siatką | 38 | 2,1 px |
| `flyspot-ring` | za szybą po stronie Finish, 2,4 m od osi, 1,5 m nad siatką | 30 | 1,3 px |
| `flyspot-sideline` | przy szybie po stronie Finish, 2,2 m od osi, 0,4 m nad siatką, kadr pionowy | 28 | 1,7 px |

Odległość od osi i wysokość w `measured` nie są z taśmy, tylko z trzech kamer naraz: biały kask zawodnika w 214 chwilach
lotu, dopasowany razem z krawędziami szyb. Komora z `dimensions.js` pasuje do prawdziwej: dwanaście szyb, drzwi pod 45°
i Ring 1,98 m nad siatką przy średnicy 4,27 m (przepisy: 2 m).

### Co zmierzono i czego nie

**Prawdziwe filmy FlySpot** (23.12, osiem Snake’ów, 134 s, Centreline + Ring + Sideline). Wszystko liczy to narzędzie, od filmu
do szkicu. Wag RTMPose nie dało się pobrać w tej sesji, więc ciało czytał BlazePose (`--detector blaze`).

| | wynik |
|---|---|
| loty na filmie Centreline | 8 z 8 (Sideline 8, Ring 9: flyer znika u góry kadru) |
| surowy odczyt BlazePose | w co czwartej klatce tułów do góry nogami, linie wzroku mijają się o 20–24 cm, wzrost 1,65 m |
| po drugim szukaniu manekina | głowa ponad 30 cm obok w 2 % chwil, do góry nogami nigdzie, wzrost 1,52 m (z wybranych ręcznie odczytów też 1,52) |
| zgranie filmów | do ok. 40 ms od najlepszego (przed poprawką do 90 ms) |
| biodra awatara od manekina | mediana 7 cm, w co dziesiątej klatce ponad 13 cm |
| punkty Toru na figurę | 22–35 |
| czas | 40 minut na dwóch rdzeniach po odczytaniu ciała, samo czytanie 35 |

**Zwrot flyera** (kolejność figur od właściciela: S-1, S-2, S-5, S-3, S-4, S-6, S-7, S-8). Sześć szkiców zgadza się z figurą
i narzędzie samo wycięło je z lotów; od cięcia ręcznego początki i końce różnią się o 0,1–0,7 s. W S-6 przez pół sekundy na
początku flyer jest odczytany tyłem do przodu. S-8 kończy się razem z filmem, jeszcze w obrocie 360 przed trzecim carvem, więc
tego carve’u nie ma czym sprawdzić i narzędzie słusznie to zgłasza. Z dokładniejszym odczytem ciała (kandydaci BlazePose
wybierani ręcznie pisanym skryptem z trzech filmów naraz) zgadza się także S-6. Same punkty bez manekina (`--points`) dają
zgodną figurę w dwóch lotach z ośmiu, a z tym dokładniejszym odczytem w trzech.

**Szkice z 25.12 wieczorem** mają ciało ze skryptów próbnych, z których powstał `manikin/`. Od wyniku narzędzia różnią się
o 11 cm w biodrach i 15 cm w nadgarstkach (mediana), a klatka piersiowa patrzy o ponad 45° inaczej w 13 % chwil.

**Verticale i Mixer na próbę.** Prawdziwego filmu jeszcze nie ma, więc manekin o znanych ruchach przeleciał V-1…V-6, V-8 i M-3
w prawdziwej pustej komorze trzech kamer (przelot nad Ringiem albo pod nim trwa 1 s), a punkty ciała były zepsute jak
prawdziwe: co czwarty odczyt do góry nogami, co trzeci z zamienionymi stronami. Narzędzie rozpoznało i ucięło wszystkie osiem,
razem z obrotami o 180° i 360°. Biodra były o 4–9 cm od prawdy, dłonie o 3–5 cm, klatka piersiowa o 8–14° (mediana).
Narysowany flyer jest łatwiejszy od prawdziwego: ma proporcje manekina i ostre brzegi, a w ruchu się nie rozmazuje.

**Piruety** były też sprawdzane na świadectwach z prawdziwych Snake’ów, obróconych o wymyślony piruet w setkach miejsc. Za
obrotem o 180° narzędzie nadąża w ok. 85 % prób, za obrotem o 360° w 40–75 %, im szybciej, tym gorzej.

**Sztuczny film, jedna kamera**: osiem Snake’ów z prototypu przeleciał manekin w ich prawdziwych czasach (133 s, 1080p,
z wejściem i zejściem do drzwi, odbiciem w szybie, szumem i zmianą światła). Punkty ciała były prawdziwe z szumem 1,5 %
wielkości ciała. Loty 8 z 8, głową w górę albo w dół 8 z 8, w poprzek widoku 4–5 cm, odległość od kamery 5–11 cm
(mediana), obrót ciała 12–25° (mediana). Prawdziwy odczyt jest dużo gorszy od takiego szumu: biodra w szkicach z 24.12, z samej
Centreline, były o 55 cm (mediana) od ciała złożonego z trzech kamer, a w co dziesiątej klatce o ponad 115 cm.

Czego nie wiadomo: jak te filmy czyta RTMPose, i jak narzędzie radzi sobie z prawdziwym filmem Verticala i Mixera.

Granice: przy jednej kamerze odległość i to, czy ciało jest przodem, czy tyłem, są zgadywane z wielkości i kształtu
sylwetki. Sylwetka zakłada jedną osobę w ruchu: ktoś chodzący za szybą może zostać wzięty za flyera. Jedna kamera
z góry albo z dołu nie wie, czy flyer jest głową w górę, i wymaga `--pose`. Studio pokazuje film przez obiektyw bez
dystorsji: w kamerze Centreline awatar rozmija się z filmem o ok. 5–10 px, w szerokich Ring i Sideline o 45–60 px.

## Jak powstają kąty

Detektor daje 26 punktów (Halpe26): 17 punktów COCO oraz czubek głowy, szyję, palce i pięty. Punkty o pewności
poniżej 0,3 są pomijane, bo detektor zgaduje wtedy zasłoniętą część ciała.

Do każdej klatki dochodzi `z`: głębia 17 punktów COCO z modelu 3D (RTMW3D-x), w metrach do kamery od środka
bioder. Dopasowanie bierze z niej jedno: po której stronie bioder jest głowa. Z jednej kamery flyer lecący głową
do kamery i głową od kamery rysują ten sam obraz, a model 3D ten kierunek widzi. Pytamy go tylko wtedy, gdy
stawia głowę co najmniej 0,35 m przed biodrami albo za nimi (mediana z trzech klatek): takie odczyty były trafne
za każdym razem, słabsze mylą się. Głębi rąk i nóg z niego nie bierzemy, bo jest gorsza niż z dopasowania
(research 3.11). Stare pliki `keypoints.json` bez `z` liczą się jak dotąd.

### Głębia z modelu ciała (`body3d.py`, opcjonalnie)

SAM 3D Body (Meta) odtwarza z jednej klatki całe ciało w 3D. `body3d.py` zapisuje z niego dla wybranych klatek
głębię punktów (metry do kamery od środka bioder) w `work/<film>.body3d.json`. `draft.mjs` bierze ten plik sam,
gdy leży obok `.keypoints.json` (w aplikacji: `body3d.json` w katalogu zlecenia), i w tych klatkach trzyma
dopasowanie przy tej głębi (`DEPTH` w `fit.mjs`). Na renderach z prawdą błąd głębi awatara spadł z 6–38 cm do
7–13 cm, a pomyłki przód–tył prawie zniknęły (research 3.14).

Plecy: nasze 26 punktów nie ma żadnego na kręgosłupie, więc `body3d.py` zapisuje też kręgosłup SAM (miednica,
cztery kręgi, szyja) i oś bioder. Dopasowanie bierze z niego jedną liczbę, wygięcie pleców (kąt między dolną
a górną trzecią odcinka miednica–szyja, `spineBend`), przeliczoną na nasz szkielet prostą zmierzoną na renderach
(`samBend`), i trzyma się jej lekko. Błąd wygięcia spadł średnio z 8,6° do 6,6°; w siadzie, gdzie SAM wygięcie
zawyża, wzrósł z 4° do 7° (research 3.15, 3.16). Pliki `.body3d.json` sprzed kręgosłupa trzeba policzyć od nowa.

SAM pilnuje też, którą stroną ciało jest zwrócone. `draft.mjs` pomija klatki, w których detektor narysował ciało
odwrotnie niż SAM (głowa w dół wobec głowy w górę; zły obrót obrazu przy niepewnym detektorze), a pojedyncze
klatki, w których SAM sam obrócił tułów wobec obu sąsiadów, liczy bez SAM. Na rolce z całą komorą zniknęło tak
13 przewrotów dopasowania o 100–180° w 0,1–0,2 s (research 3.16).

    ./body3d-setup.sh     # raz: kod Meta, venv z torch na CPU i 2,8 GB wag w body3d/ (razem ok. 4 GB)
    body3d/venv/bin/python body3d.py work/W_gkJxJ_eFM.mp4 --ranges 7-38 --every 3

Na tym laptopie (i7-1185G7, bez GPU) jedna klatka to ok. 20 s, stąd `--every`: co trzecia z pięciu klatek na
sekundę to ok. pół godziny na minutę filmu. Klatki bez pomiaru dopasowanie liczy jak dotąd, a śledzenie w czasie
przenosi na nie głębię sąsiadów. Przerwany przebieg można wznowić: klatki już w pliku są pomijane. W aplikacji
uruchamia go kolejka po szkicu szybkim (wyżej, „Aplikacja”). Nic nie wychodzi z komputera.

Licencja SAM (kod i wagi) pozwala na użytek komercyjny, MHR (model ciała) jest na Apache-2.0. Oficjalne repo wag
wymaga konta i zgody Meta, więc `body3d-setup.sh` pobiera publiczną kopię i sprawdza, że to bit w bit pliki Meta
(sumy sha256 z oficjalnych wskaźników LFS); inny plik usuwa. Kod Meta (SAM 3D Body i DINOv3, który model ładuje
przez `torch.hub`) jest przypięty do commitów.

Odcinek z jedną etykietą jest dopasowywany jako ciąg klatek (`fitSequence` w `fit.mjs`). Każda klatka liczy się
najpierw osobno. Mediana tych wyników wyznacza punkt startu, a potem każda klatka zaczyna od wyniku sąsiedniej
i płaci za odejście od niego. Bez tego ta sama stała pozycja wychodzi w sąsiednich klatkach o 40° inaczej, bo
z jednego ujęcia nie widać, czy kończyna idzie do kamery, czy od niej. Płaci też za obrót całego ciała o ponad
60° między sąsiednimi klatkami: flyer tak szybko się nie obraca, a cięcie w filmie i tak wygrywa.

Pewność stawu mówi, na ile wynik ze śledzenia zgadza się z wynikiem tej samej klatki liczonej osobno. Porównywane
są kierunki kończyn, nie kąty: ten sam kierunek ramienia da się zapisać różnymi kątami barku. Zero jest przy
różnicy 70° dla stawu widzianego wyraźnie, a przy słabo widzianym odpowiednio wcześniej (70° razy ocena
detektora). Sama ocena detektora nie obniża już wyniku: na filmach z tunelu wynosi ok. 0,5, więc dawniej staw nie
mógł jej przekroczyć nawet przy pełnej zgodności. Na renderach o znanej pozycji próg 0,5 przechodzi 82–88 %
stawów (dawniej 55–63 %), a o ponad 30° myli się 2–3 % z nich (dawniej do 2 %); z SAM, gdy szkic zaczyna od złej
Pozycji, 11 % (dawniej 9 %). Oś czasu w aplikacji pokazuje pod klatkami najsłabszy staw ręki albo nogi z ±0,25 s.
`draft.mjs` przyjmuje stawy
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

Bez pliku kamery film nie mówi, gdzie stała kamera, więc przyjmujemy (`FILM_CAMERA` w
`src/scene/dimensions.js`): stoi nieruchomo po stronie widowni, 4,2 m od osi komory (`--camera-distance`),
a środkowe położenie flyera z zaznaczonych odcinków to oś komory na wysokości lotu. Lot przez całą wysokość
komory jest podnoszony tak, żeby nie schodził pod siatkę. Tor zostaje taki jak na filmie: biodra nie wychodzą
za szybę ani ciało pod siatkę, ale sufit lotu studia (4,5 m) go nie przycina, bo prawdziwe komory bywają wyższe.

### Kamera filmu (`camera.py`)

Komora to pionowy walec, więc jej proste linie to piony: łączenia szyb, listwy świetlne, słupki. W kadrze
zbiegają się w jednym punkcie i ten punkt mówi, gdzie dla kamery jest „góra” tunelu. Z niego wychodzi
pochylenie i przechył kamery w każdej klatce, także gdy kamera idzie za flyerem w górę tunelu. Plik
`.camera.json` niesie dla każdej próbkowanej klatki:

- `up`: kierunek „góry” tunelu w osiach kadru (dla obiektywu o ogniskowej równej szerokości kadru);
- `share`: jaka część długości wszystkich linii w kadrze zgadza się z tym punktem;
- `shot`: numer ujęcia, rosnący na każdym twardym cięciu (siatka 4 × 4 histogramów barwy, skok ponad 0,6
  i ponad trzykrotność otoczenia);
- `focal` dla całego filmu: ogniskowa w pikselach, tylko gdy kamera obracała się na tyle, żeby dało się ją
  policzyć z ruchu tła (jak przy sklejaniu panoram). Gdy kamera stoi, ogniskowa wynika jak dotąd z założonej
  odległości (`--camera-distance`).

`path.mjs` liczy wtedy ujęcie po ujęciu, z prawdziwej perspektywy:

- pochylenie i przechył kamery są zmierzone, więc stały skos flyera zostaje jego skosem. Bez pomiaru
  pochylenie wspólne wszystkim klatkom było zdejmowane jako pochylenie kamery (RealFly: 13,5° prawdziwego
  skosu znikało);
- odległość flyera od kamery to ogniskowa podzielona przez skalę dopasowania, a kierunek to promień przez
  biodra. Kamera, która podnosi się za flyerem, daje mu więc wysokość, zamiast zostawiać go w środku kadru
  (RealFly: lot 1,4–3,1 m zamiast 1,3–1,8 m);
- kamera każdego ujęcia stoi tam, skąd środkowe położenie flyera w poprzek to oś komory, a dolne 20 % lotu
  leży na wysokości lotu. Nadal patrzy od strony widowni: piony nie mówią, z której strony komory stała;
- plik Toru (`.clips.json`) niesie obok Toru `eye`: kamerę filmu w czasie Toru (położenie, obrót, kąt widzenia,
  numer ujęcia). Studio patrzy przez nią (`src/scene/filmEye.js`), a do zapisanego Toru ona nie trafia.

Na końcu `camera-fit.mjs` dopasowuje tę kamerę do gotowego, wygładzonego Toru, tak żeby awatar leżał na flyerze.
Tor się od tego nie zmienia, a źle ustawiona kończyna dalej rozmija się z filmem.

Odczyt pionów liczy się tylko wtedy, gdy zgadza się co najmniej 30 % długości linii, kamera nie leży na boku
(przechył poniżej 30°, pytane tylko poniżej 60° pochylenia) i sąsiednia klatka go potwierdza (do 4° plus 80°
na sekundę odstępu). Ujęcie, w którym przechodzi to mniej niż połowa klatek, liczy się po staremu. Na RealFly
i na rolce z całą komorą przechodzą wszystkie ujęcia, na rolce z bliska jedno.

Granice: obiektyw jest liczony jak otworkowy, a szeroki kąt wygina piony przy brzegu kadru; kamera, która
obraca się w bok, jest czytana jako flyer lecący w poprzek; wysokość samej kamery nad siatką jest założona.
Przenikań między ujęciami nie wykrywamy (na RealFly to, co wyglądało na przenikania, było kamerą podnoszącą
się za flyerem).

Miara „czy awatar pokrywa się z filmem” (research 3.10): awatar z Toru rzutowany z powrotem założoną kamerą
na wykryte punkty każdej klatki, w centymetrach przy flyerze. Render z ruchem ciała: 5 cm, rolka z bliska
13 cm, rolka z całą komorą 11 cm (wcześniej 12, 28 i 58 cm). Z innej strony niż kamera filmu ręce i nogi
bywają na złej głębokości: jedna kamera jej nie widzi.

Zmierzone (research 3.9): rig lecący po okręgu z pełnym obrotem przed kamerą z perspektywą wraca z błędem
położenia 5–7 cm (głębia do 0,2 m) i kursu 1–2°; na renderach playera z prawdziwym detektorem kurs myli się
o 2–3° w pozycjach pionowych i 6–7° na brzuchu i plecach.

Czego to nie umie: kamery, która obraca się w bok, chodzi albo przybliża (położenie w kadrze przestaje
znaczyć położenie w komorze). Etykiety odcinków są nadal ręczne.

Gdy flyer leci prosto na kamerę albo od niej, o kierunku rozstrzyga głębia głowy z modelu 3D. Na rolce z bliska
awatar leżał tyłem do kamery w 15 z 37 klatek zbliżenia, teraz w żadnej. Gdy model nie jest pewny (flyer mały
w kadrze, ciało w poprzek widoku), zostaje samo dopasowanie i odwrócenie nadal może się zdarzyć; trzyma je
wtedy tylko ciągłość z sąsiednimi klatkami.

## Testy

    venv/bin/python -m unittest test_detect.py test_camera.py test_flights.py
    venv/bin/python -m unittest test_manikin.py        # ok. 2 minut: cały program na trzech narysowanych filmach
    node --test '*.test.mjs'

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
