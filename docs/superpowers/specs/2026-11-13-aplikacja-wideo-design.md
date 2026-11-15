# Aplikacja „Wideo”: lokalne narzędzie do szkiców z filmu

**Data:** 2026-11-13 · **Status:** przyjęty przez właściciela 13.11 („zrób to najlepiej, jak potrafisz”) · **Gałąź:** `claude/aplikacja-wideo`

Rozwija `tools/pose-from-video/` (PR #69 i #74, na produkcji od 12.11). Research i wyniki prób:
`docs/research-pozycje-z-wideo.md`, opis potoku: `tools/pose-from-video/README.md`.

## Po co

Dziś szkic z filmu powstaje w zakładce „Wideo” studia, ale tylko gdy studio działa lokalnie z bazą
(`npm run dev` i Django), a najdokładniejsza ścieżka (SAM 3D Body: głębia i plecy) wymaga terminala.
Zakładka liczy samym RTMPose, czyli słabiej, niż umiemy. Wynik trzeba potem ręcznie przenieść plikiem
na produkcję.

Właściciel (13.11) chce osobnej aplikacji lokalnej: pobrać repo, odpalić jednym poleceniem, dostać
możliwie dokładny szkic, który sam trafia na app.made4.pl jako szkic do doszlifowania. Czas liczenia
nie jest problemem („może trwać długo, niech działa w tle”), dokładność jest. Do oceny wyniku chce
widzieć awatara nałożonego na film.

## Cele

1. Jedno polecenie (`npm run wideo`) uruchamia aplikację lokalną bez Django i bez lokalnej bazy.
2. Dokładny szkic jest domyślny: SAM 3D Body wchodzi do potoku aplikacji, bez terminala.
3. Liczenie idzie w tle, w kolejce, z postępem i wznawianiem po przerwaniu.
4. Gotowy szkic trafia na produkcję jako nieopublikowany rekord, kluczem konta z pliku `.env`.
5. Flyera na filmie da się wskazać kliknięciem (decyzja 14.11; zastąpiła prostokąt komory).
6. Ocena wyniku na filmie: podgląd „awatar na filmie” i pasek zgodności na osi czasu, który pokazuje,
   gdzie szkic rozchodzi się z filmem.
7. Dwa znane braki dopasowania naprawione: flyer pod sufitem i film bez pionów w kadrze.

## Poza zakresem

- Obraz Dockera i instalacja u innych osób. Wróci, gdy narzędzie ma odpalać ktoś poza właścicielem.
- Karta graficzna. Ten komputer jej nie ma; patrz „Lepszy komputer”.
- Eksport MP4 nałożonego filmu. Do oceny szkicu wystarczy podgląd na żywo; `videoExport.js` czeka,
  aż właściciel będzie chciał komuś pokazać nagranie.
- Inne zmiany w dopasowaniu (`fit.mjs`, `path.mjs`) niż dwa braki z etapu 6.
- Lot z dwóch kamer naraz.
- Oznaczanie w bibliotece studia, że rekord pochodzi z filmu.

## Czego ma nie być (nawet jeśli działa)

- Klucza ani hasła w przeglądarce, w repo albo w logach.
- Filmu albo klatek z filmu na serwerze. Na produkcję idą tylko Tor, Figura, Sekwencja (JSON).
- Kontrolek pomocnika w zbudowanym studiu na made4.pl.
- Publikowania czegokolwiek samoczynnie. Szkic zawsze wchodzi z `published=False`.
- Nadpisania albo skasowania jakiegokolwiek rekordu na produkcji przez aplikację.

## Stan kodu (rozeznanie 13.11, `origin/main` = `8c1ac69`)

1. **Pomocnik to wtyczka Vite.** `tools/pose-from-video/studio.mjs` wystawia `/local/video/films…`
   tylko w serwerze deweloperskim; `vite.config.js` wpina go zawsze, a `VideoTab.jsx` chowa kontrolki
   za `import.meta.env.DEV`. Stany zlecenia: `download → film → detect → camera → fit → drafted`
   albo `error`. Jedno zlecenie naraz, nowy film przerywa poprzedni; stan żyje w pamięci procesu.
2. **Dopasowanie korzysta z kodu aplikacji.** `fit.mjs`, `draft.mjs` i `path.mjs` importują
   `src/scene/rig.js`, `src/poses/*`, `src/anim/clip.js`, `src/scene/dimensions.js`. Dlatego narzędzie
   zostaje w tym repo: kopia w osobnym repo rozjechałaby się z awatarem aplikacji.
3. **SAM 3D Body jest poza aplikacją.** `body3d.py` (`--ranges`, `--every`, `--keypoints`, `--camera`)
   zapisuje `.body3d.json`; `draft.mjs` bierze ten plik sam, gdy leży obok `.keypoints.json`.
   `body3d-setup.sh` instaluje kod Meta, osobny venv z torch na CPU i 2,8 GB wag (razem ok. 4 GB),
   wagi sprawdza po sha256. Ok. 20 s na klatkę na CPU.
4. **Prostokąt komory jest tylko w terminalu:** `detect.py --chamber x0,y0,x1,y1`.
5. **Nakładanie jest w jedną stronę.** `src/scene/FilmOverlay.jsx` kładzie film na scenę w połowie
   przezroczystości, patrząc przez kamerę filmu (`filmEye.js`). Awatara na pełnym filmie nie ma.
6. **Eksport MP4 już istnieje** dla zwykłych przebiegów: `src/scene/videoExport.js` (Mediabunny,
   stałe 30 kl./s, scena krokowana ręcznie). ffmpeg w systemie nie ma i nie jest potrzebny.
7. **Zapis lotu z filmu:** `saveVideo` w `src/App.jsx` zapisuje Tor, Figurę (jeden flyer na Torze) albo
   Sekwencję (Tor i Figura na każdy odcinek) przez `src/data/repo.js`, czyli sesją i CSRF.
8. **API:** DRF, wyłącznie `SessionAuthentication`, logowanie tylko przez Google. Zapis:
   `/api/clips/`, `/api/formations/`, `/api/sequences/`, autor = zalogowany. Zalogowani instruktorzy
   widzą wszystkie rekordy, także nieopublikowane; niezalogowani tylko `published=True`.
9. **Produkcja:** PostgreSQL na MyDevil, wdrożenie samo przez GitHub Actions po scaleniu do `main`.
10. **Ten komputer:** 8 rdzeni, 31 GB RAM, bez karty graficznej, bez ffmpeg, Docker jest.
    Instalacja narzędzia (venv 0,5 GB, SAM 4 GB, pliki robocze) leży w worktree `tunnel.lab-wideo`.

## Rozważone drogi

**A. Jedno polecenie na tym, co jest.** Skrypt instaluje zależności i otwiera studio na zakładce
„Wideo”. Najmniej pracy, ale dalej trzeba odpalać całe studio z Django i bazą, a narzędzia do filmu
zostają wmieszane w edytor.

**B. Osobna mała aplikacja w tym samym repo (wybrana).** Własna strona z jednym ekranem, serwer Vite
z pomocnikiem, bez Django. Awatar i dopasowanie z tego samego kodu co aplikacja.

**C. Obraz Dockera.** Działa wszędzie tak samo, ale waży 5–6 GB i ma sens dopiero dla innych osób.
Da się dołożyć na B.

Odrzucone wcześniej: osobne repo (punkt 2 wyżej) i okno desktopowe (pakowanie Pythona z 4 GB modeli
nic nie daje ponad kartę przeglądarki).

**Wgrywanie na produkcję.** Właściciel zaproponował dane bazy w `.env`. Rozważone dwie drogi:

- *Prosto do bazy* istniejącym `import_clips --draft`: bez zmian na serwerze, ale hasło do całej bazy
  produkcyjnej leży obok narzędzia, które ściąga filmy z sieci i uruchamia cudzy kod modeli; lokalny
  kod musi być w wersji produkcji; polecenie nie umie Figur ani Sekwencji.
- *Klucz konta przez API (wybrana, decyzja właściciela 13.11):* klucz ma tylko prawa jednego konta,
  zapis przechodzi tę samą kontrolę co „Zapisz” w studiu i obsługuje Tor, Figurę i Sekwencję.
  Koszt: mała zmiana na serwerze i jedno wdrożenie.

## Projekt

### 1. Uruchomienie

`npm run wideo` robi po kolei:

1. Sprawdza venv narzędzia; gdy go nie ma, tworzy go i instaluje `requirements.txt`.
2. Sprawdza instalację SAM 3D Body. Gdy jej nie ma, aplikacja startuje i mówi wprost, że tryb dokładny
   wymaga `body3d-setup.sh` (4 GB, kod Meta). Tej instalacji skrypt nie robi sam.
3. Startuje serwer Vite z osobną konfiguracją: tylko strona `wideo.html` i pomocnik, adres
   `127.0.0.1` (nie cała sieć, inaczej niż `npm run dev`), własny port.
4. Otwiera stronę w przeglądarce.

`wideo.html` to drugi plik wejściowy w korzeniu repo. `vite build` buduje tylko `index.html`, więc
strona nie trafia na produkcję; test builda ma to sprawdzać (brak adresu pomocnika i napisów
aplikacji w `dist`).

Katalog Pozycji (lista do odcinków i punkt wyjścia dopasowania) pomocnik pobiera z produkcji
(`GET /api/poses/` z kluczem) i trzyma kopię w `work/` na pracę bez sieci.
Dzięki temu Pozycje, na które wskazuje Tor (`poseId`), na pewno istnieją tam, dokąd szkic trafi.
Rekordy API zamienia na Pozycje tym samym kodem co studio (`src/data/repo.js`).

### 2. Ekran

**Wybrany układ (właściciel 13.11): C, kolejka w szufladzie.** Film na całą szerokość, pod nim oś
czasu z paskiem zgodności, niżej pas ustawień zlecenia (odcinki, komora i „Zrób szkic”, wgrywanie).
Kolejka wysuwa się z lewej po kliknięciu „Kolejka · N”; zamknięta zostawia na przycisku liczący się
film, jego postęp i liczbę niewgranych. Na komputerze szuflada startuje otwarta, na tablecie zamknięta.
Makiety: https://claude.ai/artifact/TUpY2Lcfiv27hc8jJoMEyY (odrzucone: A, kolejka w kolumnie, za mały
film; B, kolejka pasem pod filmem, za niski film na tablecie).

Szkic wyjściowy sprzed makiet:

```
┌ Kolejka ──────────┬ Film i scena ────────────────────────────────────┐
│ + link / plik     │  [ Obok siebie | Awatar na filmie | Film na      │
│                   │    scenie ]                                      │
│ ▸ RealFly back    │  ┌──────────────────────────────────────────┐    │
│   dokładnie 41%   │  │                                          │    │
│   zostało ~35 min │  │        film + awatar                     │    │
│ ✓ AXIS rolka      │  │                                          │    │
│   wgrany · Tor    │  └──────────────────────────────────────────┘    │
│ … Downunder       │  ▶  ├──■■■■──────■■■■■■──────────┤  0:07 / 0:41  │
│   czeka           │      ───▁▁▁▂▇▇▂▁──▁▁▁▁▂▂▁▁───  zgodność z filmem │
├───────────────────┴──────────────────────────────────────────────────┤
│ Odcinki: 0:07–0:17 back-neutral ×  0:18–0:29 back-up ×  [+ odcinek]  │
│ Komora: [Zaznacz na filmie]     Po policzeniu wgraj jako: [Tor ▾]    │
│ [Zrób szkic]                    Nazwa: [RealFly back fly]            │
└──────────────────────────────────────────────────────────────────────┘
```

Zakładka „Wideo” w studiu traci kontrolki lokalne (link, plik, odcinki, „Zrób szkic”) i zostaje
z tym, co działa na produkcji: wczytanie szkicu z pliku, „Tor obok filmu”, „Nałóż film”, zapis.
Części wspólne (`FilmPane`, `Segments`, `useVideoAnalysis`) przechodzą do aplikacji albo są
współdzielone, bez drugiej kopii.

**Zmiana dla właściciela:** po tej pracy `npm run dev` nie robi już szkiców z filmu; robi je
`npm run wideo`.

### 3. Potok i kolejka

Jedno zlecenie przechodzi:

```
download → film (odcinki, komora) → detect → camera → fit → szkic szybki
                                                   → body3d → fit → szkic dokładny → upload
```

- **Szkic szybki najpierw.** SAM i tak potrzebuje punktów z `detect.py`, więc po kilku minutach widać
  szkic z samego RTMPose. Służy do sprawdzenia odcinków i komory, zanim pójdą godziny liczenia.
  Nie ma przełącznika trybów: dokładny szkic zastępuje szybki, gdy jest gotowy.
- **Gęstość klatek SAM z pomiaru, nie z założenia.** Etap 3 zaczyna się od porównania „każda klatka”
  i „co trzecia” na renderach awatara ze znaną prawdą (`loop-check.mjs`: błąd głębi i kątów) oraz na
  RealFly (pasek zgodności, liczba przeskoków). Każda klatka zostaje domyślna tylko wtedy, gdy błąd
  spada wyraźnie; inaczej domyślna jest co trzecia, a każda klatka zostaje opcją zlecenia. Wynik
  pomiaru trafia do `docs/research-pozycje-z-wideo.md`. **Wynik (research 3.18):** każda klatka
  usunęła przewroty dopasowania na rolce RealFly (10 → 1), więc jest domyślna (`SAM_EVERY = 1`);
  „Szybciej: SAM co trzecią klatkę” zostaje opcją zlecenia.
- **Kolejka:** zlecenia liczą się po kolei, jedno naraz (SAM zajmuje wszystkie rdzenie). Nowy film
  nie przerywa trwającego. Kolejność da się zmienić, zlecenie anulować.
- **Trwałość:** stan zlecenia w `work/studio/<id>/job.json`, wyniki pośrednie na dysku. Zamknięcie
  karty niczego nie przerywa. Po zatrzymaniu i ponownym `npm run wideo` kolejka rusza dalej,
  a policzone klatki (detekcja, SAM) nie liczą się drugi raz. `body3d.py` musi zapisywać wynik
  przyrostowo.
- **Zmiana odcinków albo wskazanego flyera** unieważnia tylko to, czego dotyczy: nowy odcinek
  dolicza swoje klatki, nowe wskazanie wybiera osobę z zapisanej detekcji na nowo i kasuje wynik SAM.
- **Postęp:** etap, procent i szacowany czas do końca z tempa ostatnich klatek.
- **Koniec:** powiadomienie przeglądarki, gdy karta jest otwarta; inaczej stan w kolejce.

Czas na tym komputerze (ok. 20 s na klatkę SAM, 10 kl./s): każda klatka to ok. 50 min na 15 s lotu
i ok. 3,5 h na 60 s; co trzecia odpowiednio ok. 17 min i ok. 1 h.

### 4. Wskazanie flyera (zmiana 14.11, zamiast komory)

Jeden film to zawsze jeden flyer; Figury wieloosobowe składa się w studiu. „Wskaż flyera” i klik na
zatrzymanym filmie dają `focus { t, x, y }` w pikselach filmu. `detect.py` zapisuje w każdej klatce
wszystkie pewnie widziane osoby (`persons`), a `pick.mjs` (`pickFlyer(frames, focus)`) prowadzi
wskazaną osobę od klikniętej klatki w obie strony po najbliższych biodrach (skok do przekątnej
ciała × (0,25 + 3·|Δt|)). Bez wskazania wygrywa jak dotąd największa pewnie widziana osoba.
`detect.py --chamber` zostaje tylko w terminalu.

### 5. Wgrywanie szkicu na produkcję

**Serwer.** Dochodzi `rest_framework.authtoken` (wbudowane w DRF, jedna tabela) i
`TokenAuthentication` obok sesji. Klucz właściciel tworzy i kasuje w adminie. Klucz daje te same
prawa API co sesja konta, do którego należy. Nagłówek `Authorization: Token …` omija CSRF, bo nie jest ciasteczkiem.

**Konto narzędzia.** Klucz nie należy do konta właściciela: to admin, więc jego klucz mógłby zmienić
i skasować każdy rekord biblioteki. Właściciel zakłada w adminie zwykłe konto instruktora, np.
„Szkice z filmu”, i klucz dla niego. Takie konto zmienia tylko własne rekordy
(`IsAuthorOrReadOnly`), więc wyciek klucza to najwyżej zepsute szkice. Admin poprawia i publikuje
cudze rekordy; wykonawca sprawdza, czy studio pozwala na to także w interfejsie, a gdyby nie,
drogą jest istniejąca „Kopia”. Pomocnik odmawia pracy z kluczem konta admina albo personelu
(`/api/me/`), z komunikatem, co zrobić.

**Lokalnie.** W głównym `.env` (ten sam plik co reszta projektu, poza repo):

    WIDEO_API_URL=https://app.made4.pl
    WIDEO_API_TOKEN=…

`.env.example` dostaje te dwa wiersze bez wartości. Klucz czyta tylko pomocnik (Node); strona
dostaje od niego najwyżej „klucz jest / nie ma”. Pomocnik wysyła wyłącznie pod `WIDEO_API_URL`.

**Co idzie.** Wybór „Wgraj jako” na zlecenie: Tor (domyślnie), Figura, Sekwencja albo „nie wgrywaj”.
Kształt rekordów jak w `saveVideo`; ta logika (co zapisać i w jakiej kolejności) przechodzi z
`App.jsx` do wspólnego modułu, z którego korzysta studio i pomocnik. Rekordy wchodzą z
`published=False`.

**Kiedy.** Samo po szkicu dokładnym. Przycisk „Wgraj teraz” wysyła to, co jest (także szkic szybki).
Ponowne wgranie tego samego zlecenia tworzy nowe rekordy z nazwą „… · 2”, „… · 3”; wcześniejszych
nie rusza. Powód: szkic wgrany wcześniej właściciel mógł już poszlifować na produkcji, a aktualizacja
zatarłaby tę pracę bez pytania. Stare szkice kasuje on sam w studiu. Pomocnik wysyła na produkcję
tylko `GET` i `POST`; listę utworzonych rekordów trzyma w `job.json`.

**Błędy.** Brak sieci albo odrzucony zapis nie gubi szkicu: zlecenie dostaje stan „niewgrany”
z komunikatem serwera i przyciskiem ponowienia.

**Widoczność.** Szkic widzą zalogowani instruktorzy (biblioteka jest wspólna), publiczny player nie.
Tak samo działa dziś każdy zapis ze studia.

### 6. Podgląd i pasek zgodności

Trzy widoki, przełącznik nad sceną:

- **Obok siebie:** film i awatar w jednym zegarze (jest).
- **Film na scenie:** film półprzezroczysty na scenie (jest, `FilmOverlay`).
- **Awatar na filmie (nowy):** film w pełnej jasności jako tło, awatar na nim, suwak
  przezroczystości awatara. Bez tunelu i scenerii, sam flyer. `FilmOverlay` dostaje tryb „pod sceną”.

Oba nakładane widoki wymagają kamery filmu. Gdy film jej nie dostał, zostaje „Obok siebie”,
a aplikacja mówi dlaczego.

**Pasek zgodności.** Pod osią czasu, dla każdej policzonej klatki: średnia odległość punktów awatara
od punktów flyera na obrazie, w ułamku wzrostu flyera, po dopasowaniu Toru (awatar rzutowany kamerą
filmu). Zielono, żółto, czerwono; progi ustawia się na dwóch filmach wzorcowych tak, żeby czerwone
były miejsca, które właściciel sam uznaje za rozjazd. Klik w pasek przewija film do tej klatki.
Klatki bez wykrytego flyera są szare, żeby brak danych nie udawał zgodności. Wartości zapisuje
`draft.mjs` obok szkicu; na produkcję nie idą. Zlecenie w kolejce pokazuje jedną liczbę: udział
klatek zielonych.

### 7. Lepszy komputer

Dokładność jednej klatki nie zależy od sprzętu (ten sam model). Karta NVIDIA od ok. 12 GB pamięci
skróciłaby liczenie szacunkowo 20–50 razy (niezmierzone), co pozwala liczyć cały film bez zaznaczania
odcinków. Teraz nie robimy nic; `README` dostaje akapit, co zmienić (torch z CUDA w
`body3d-setup.sh`, wybór urządzenia w `body3d.py`).

## Etapy (każdy to osobny PR do `main`)

1. **Klucz API na serwerze.** Jedyna zmiana na produkcji w tej pracy; użytkownik niczego nie zobaczy.
2. **Aplikacja:** `npm run wideo`, strona, dzisiejszy potok przeniesiony ze studia, katalog Pozycji
   z produkcji. Na początku makiety ekranu do wyboru.
3. **Kolejka w tle, wznawianie, SAM w potoku, wskazanie flyera kliknięciem.**
4. **Wgrywanie szkicu.**
5. **Ocena wyniku:** „awatar na filmie” i pasek zgodności.
6. **Dwa braki dopasowania.**
   - *Flyer pod sufitem jest niewykrywany* (`docs/handoff.md`). Najpierw odtworzenie na filmie
     wzorcowym i ustalenie, czy gubi go detektor osób, czy filtr po detekcji; pomysły w researchu 3.12.
   - *Film bez pionów w kadrze nie dostaje kamery filmu*, więc nie ma na nim ani „awatara na filmie”,
     ani paska zgodności. Najpierw rozeznanie metod automatycznych; gdy żadna nie jest pewna, tryb
     ręczny: właściciel ustawia awatara na flyerze w jednej klatce, a kamera filmu wynika z tego
     ustawienia.
   Ten etap zaczyna się od rozeznania i krótkiej notatki z wyborem metody; dopiero potem kod.

Po etapie 4 narzędzie robi to, o co chodziło; etap 5 pokazuje, gdzie szlifować, etap 6 podnosi
dokładność tam, gdzie dziś jej nie ma.

## Miara sukcesu

Zgodnie z ustaleniem właściciela: obraz wobec filmu, nie same testy.

- Film RealFly `W_gkJxJ_eFM` (7–38 s) i rolka `DeuJJsXMQuy` policzone w aplikacji dają szkic taki
  sam jak dzisiejsza ścieżka z terminala z SAM (te same pliki wejściowe, ten sam Tor).
- W widoku „Awatar na filmie” awatar pokrywa flyera na tych dwóch filmach; właściciel ogląda
  i ocenia.
- Szkic policzony przy zamkniętej karcie jest po powrocie na app.made4.pl jako nieopublikowany Tor.
- Przerwane liczenie po ponownym uruchomieniu kończy się bez liczenia gotowych klatek od nowa.
- Czerwone odcinki paska zgodności pokrywają się z miejscami, które właściciel wskazuje na filmie
  jako rozjazd.
- Klucz konta narzędzia nie pozwala zmienić rekordu innego autora (test na serwerze).

Testy: `node --test` dla kolejki, wznawiania i klienta wgrywania (serwer udawany), pytest dla klucza
API, `e2e/video.spec.js` przepisany na nową stronę, test builda z punktu 1.

## Decyzje autora projektu (do sprawdzenia przy czytaniu)

- Szkic szybki zawsze przed dokładnym, bez przełącznika trybów.
- Gęstość klatek SAM wybiera pomiar na początku etapu 3.
- Klucz należy do osobnego konta instruktora, nie do konta admina.
- Domyślne „Wgraj jako”: Tor.
- Kontrolki lokalne znikają z zakładki „Wideo” w studiu.
- Klucz w głównym `.env`, nie w osobnym pliku narzędzia.
- Aplikacja słucha tylko na `127.0.0.1`.
- SAM instaluje się osobnym, jawnym krokiem, nie przy pierwszym uruchomieniu.
- Eksport MP4 wycięty; pasek zgodności w etapie 5; braki dopasowania jako etap 6.
- Ponowne wgranie tworzy nowy, numerowany rekord zamiast aktualizować poprzedni.

## Zostaje dla wykonawcy

- Kształt osobnej konfiguracji Vite i numer portu.
- Format `job.json` i sposób przyrostowego zapisu w `body3d.py`.
- Podział `VideoTab.jsx` między studio i aplikację.
- Sposób rysowania filmu pod sceną (płaszczyzna za awatarem albo przezroczyste płótno nad `<video>`).
- Dokładne adresy pomocnika dla kolejki i wgrywania.
