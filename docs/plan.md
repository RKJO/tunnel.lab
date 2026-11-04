# Plan całości projektu

Ustalenia z sesji strategicznej 2026-09-14. To jest źródło prawdy dla
roadmapy — README opisuje stan aplikacji, ten plik opisuje dokąd zmierzamy.

## Cel

Propagowanie indoor skydivingu i skydivingu oraz budowa marki instruktora
i coacha latania w tunelu — więcej coachingu i zapisów na zajęcia.

Trzy części w jednym łańcuchu produkcji, budowane w tej kolejności:

```
TUNNEL.LAB          →    STRONA INTERNETOWA       →    SOCIAL MEDIA
fabryka pozycji          wizytówka + blog              dystrybucja
i wizualizacji           + rezerwacje                  gotowych filmów
```

## Część 1 — Tunnel.lab: fabryka pozycji (rozwijana najpierw)

Główne narzędzie produkcyjne — tu powstają wszystkie pozycje, figury
i wizualizacje.

### Model danych: Pozycja → Tor → Sekwencja

Ustalone w sesji 2026-09-16 — trzy poziomy, od szczegółu do ogółu. To jest
kontekst dla wszystkich punktów niżej (zwłaszcza 7), nie zmienia ich
numeracji.

- **Pozycja** — statyczna konfiguracja ciała (Belly, Back, Sit, Head Down,
  Door...). Bez ruchu, bez czasu.
- **Tor** — Pozycja w ruchu: sekwencja **waypointów** (punkt w przestrzeni
  komory + przypisana Pozycja + kurs), między którymi ciało płynnie
  przechodzi. "Waypoint" zamiast dotychczasowego "waypoint" — "waypoint" myli
  się z waypointem piersiową w apce o ciele, a "waypoint" to termin z nawigacji/
  lotnictwa, który pasuje do domeny latania w tunelu i do żargonu
  instruktora. Zmiana nazwy obejmuje całą apkę (UI, komentarze w kodzie),
  nie tylko nowy panel.
- **Sekwencja** — kilka Torów złączonych EDYTOWALNYMI przejściami
  (transition), np. Head Down → transition → Vertical → transition →
  Shuffler. NIE zaimplementowane — duży, osobny temat (nowy model danych,
  logika playera na granicy dwóch torów, UI do układania kolejności).

**Kierunek panelu bocznego / paska toru — ZROBIONE** (2026-09-18, `main`).
Sekwencja została z tej sesji wycięta i czeka; przed nią idzie jeszcze sesja
konsolidacyjna, opisana na górze `docs/handoff.md`. Opis kierunku zostaje
jako zapis decyzji: panel boczny = biblioteka (zapisywanie, przełączanie
między zapisanymi Pozycjami/Torami/Sekwencjami), dolny pasek = aktywna
edycja aktualnego Toru, w trzech zakładkach **Ciało / Tor / Waypoint**
(PoseTuner przenosi się z panelu bocznego do zakładki "Ciało", player
zostaje wspólny dla wszystkich trzech zakładek, na samym dole). Klikalna
makieta z tej sesji: https://claude.ai/artifact/3j8hyUqF1nCi5VhiYqhyKG.

1. **Cztery działy jako dane** — działy treści to rekordy w bazie,
   nowy dział dodaje się z panelu admina bez zmian w kodzie. Seed:
   Body Flight Positions · Dynamic (solo / 2-way / 4-way) ·
   FS (2-way / 4-way) · VFS.
   **Dane zrobione** 2026-09-23 (tabela `Discipline` z czterema działami,
   nowy dodaje się w adminie; podpinana do Figur i Sekwencji). Biblioteka
   po działach jeszcze nie przegląda — jak ma to wyglądać, rozstrzyga sesja
   UX/UI z punktu 8 (decyzja właściciela 2026-10-12).
2. **Wielu flyerów — konfiguracje 1 / 2 / 4** — figury zespołowe.
   Priorytet #1: odblokowuje działy 2-way i 4-way.
   **Zrobione** 2026-09-14, przyjęte przez właściciela 2026-09-16; stoją na
   tym Figury, Sekwencje i generator rund. Otwarte, bez terminu (właściciel
   2026-10-12: „niekoniecznie teraz”): postać zapisana w Figurze (dziś wybór
   awatara żyje tylko w przeglądarce) oraz chwyty między flyerami dla FS/VFS
   (bez projektu, wymaga osobnej dyskusji).
3. **Otoczenie i scenerie** — tunel osadzony w przestrzeni (podłoga,
   tło) oraz sceneria nieba: ta sama pozycja pokazana w skoku —
   samolot, freefall, chmury, otwarcie spadochronu i odlot. Fokus
   zostaje na swobodnym spadaniu. Research: `docs/research-sceneria-awatary.md` (gałąź
   `claude/research-sceneria-awatary`, 2026-10-02).
   **Niebo (freefall) zrobione** 2026-10-07 na gałęzi `claude/sceneria-niebo` — spec
   `docs/superpowers/specs/2026-10-07-sceneria-niebo-hala-design.md`, scalone 2026-10-08 (PR #17);
   proceduralny wygląd nieba odrzucony przez właściciela, filmy z nieba idą z Blendera
   (`tools/blender-scenery/`). **Hala tunelu zrobiona** 2026-10-08 na gałęzi `claude/sceneria-hala`
   (z `main`, PR do otwarcia): generyczna hala z wyborem Deski / Beton / Bez hali na listwie Kamera,
   dyfuzor nad szybą, szyba z odbiciami i wycięciem na drzwi (handoff). Samolot i spadochron — dużo
   później. Następny temat: awatary (research sekcja 1 i pytania 1–9).
4. **Eksport wideo** — render przebiegu do pliku; surowiec dla social. **Zrobione** 2026-10-04,
   scalone i wdrożone 2026-10-07 (PR #16) — spec
   `docs/superpowers/specs/2026-10-02-eksport-wideo-design.md`; decyzje czekają na potwierdzenie
   właściciela (handoff).
5. **Awatary** — research od zaraz (dostępne modele, licencje, pipeline
   Blender→glTF, retarget na obecny silnik), potem biblioteka postaci:
   stylizowane-ale-realistyczne plus wersje fun. Własne projekty —
   bez cudzego IP w materiałach publikowanych publicznie.
   Research zrobiony: `docs/research-sceneria-awatary.md` (2026-10-02) — 19 pytań na wspólną sesję.
   **Zrobione** 2026-10-09 (PR #20): 6 postaci z Tripo ze zdjęć, kask Cookie G35, wybór w Szyku.
   Brief, stan, decyzje, otwarte punkty i referencje w jednym miejscu: `docs/awatary.md`.

   > Notatka do researchu (awatary, ale też otoczenie i scenerie z punktu 3):
   > sprawdzić Meshy.ai (https://docs.meshy.ai/llms.txt,
   > https://www.meshy.ai/pl/mcp) i Tripo3D (https://studio.tripo3d.ai) jako
   > źródła generowania modeli 3D.
6. **Przepływ powietrza** — włączany widok strug omijających ciało
   flyera; edukacyjne i pokazowe zarazem.
7. **Równolegle przez cały etap: treści** — pozycje (komplet belly
   i dalej), figury wg taksonomii IBA i reguł FAI. Źródła: wiedza
   własna instruktora, IBA, zawody indoor skydivingu, Leo Volkov
   (body flight positions), Art of Flying.
8. **Sesja UX/UI: menu, panel boczny i biblioteka** (dodane 2026-10-10) —
   osobna sesja układania nawigacji pod użyteczność: panel boczny figur,
   sekwencji i biblioteka (Pozycje / Tory / Figury / Sekwencje, działy z
   punktu 1). Edycja projektowana wyłącznie pod desktop. Wykonać PO
   punktach 1–2 (działy, wielu flyerów) — od nich zależy struktura menu —
   i PRZED UI Sekwencji, żeby nowy typ trafił od razu w przemyślany układ.
   Start jak każdy etap: plan mode i 10 pytań.
   **Układ zbudowany 2026-10-12 na gałęzi `claude/uklad-studia` (osiem kroków, spec
   `docs/superpowers/specs/2026-10-12-uklad-studia-design.md`), czeka na ocenę właściciela i PR.**
   Zakres po rozmowie z właścicielem: pasek boczny
   i dolny, start pracy, rozdzielenie edycji od biblioteki, zapis w jednym
   miejscu, przeglądanie po działach; układ ma dać player dla widza przez
   odjęcie edycji (Część 2, punkt 3). Trzy makiety czekają na wybór
   (`docs/handoff.md`). Osobny krok po układzie: suwaki ciała w partiach
   (jedna otwarta naraz) i nowy ruch — rotacja miednicy z wpływem na uda;
   ten drugi to praca w silniku pozy, nie tylko w UI.
9. **Panel admina: publikacja na stronie** (dodane 2026-10-10) — przy
   każdej Pozycji, Torze, Figurze i Sekwencji opcja „dostępne do
   przeglądania na stronie”. Zasila publiczny odtwarzacz z Części 2.
   Stan 2026-10-13: opcja jest — pole `published`, w adminie „widoczne dla
   oglądającego”: checkbox w karcie Pozycji i wprost na listach Torów, Figur
   i Sekwencji; niezalogowany dostaje z API tylko zaznaczone rekordy.
   Otwarte, do rozstrzygnięcia przy playerze: zależności — zaznaczona Figura
   z niezaznaczonym Torem albo Pozycją nie odtworzy się u oglądającego
   (kaskada przy zaznaczaniu albo API dokładające zależności). To samo pole
   decyduje, czy generator rund bierze cudzą Figurę.
10. **Pozycja ze zdjęcia** (dodane 2026-10-10) — wgranie zdjęcia flyera
    i ułożenie na jego podstawie Pozycji w studiu; przyspiesza budowę
    biblioteki z punktu 7. Granice metody (nazwane z góry): estymacja pozy
    ze zdjęcia daje punkt wyjścia, nie gotową pozycję — pozycje body flight
    są nietypowe (poziome, kończyny w skrócie perspektywicznym, zasłonięcia
    przez kombinezon i innych flyerów), a głębia z jednego zdjęcia jest
    niejednoznaczna. Wynik trafia do ręcznego dostrojenia w zakładce Ciało.
    Najpierw krótki research i prototyp na 5–10 prawdziwych zdjęciach
    (estymacja 2D → 3D, mapowanie na szkielet aplikacji, miara błędu wobec
    ręcznie ułożonej Pozycji), dopiero potem UI. Zdjęcie służy tylko do
    odczytu pozy i nie jest zapisywane ani publikowane.

### Co zostało do zrobienia — układ właściciela z 2026-10-10

Punkty 1–7 wyżej to historia etapu ze statusami. Otwarte tematy właściciel zebrał w działy:

1. **Awatary — jeden duży dział** (szczegóły i stan: `docs/awatary.md`):
   - *Wygląd:* decyzja, co wziąć ze szkicu PR #22 (kask z gładką szybką, Skydiverka z kontenerem Skydivera,
     manekin robot — nie do merge, dopóki właściciel nie wybierze części); twarze neutralne przed publikacją;
     postać „fun”.
   - *Kombinezon:* łopotanie luźnego materiału u skydiverów (shader); kolor i logo per flyer (Made4, sponsor).
   - *Proporcje i szkielet:* wzrost kobiet (dziś 1,8 m jak mężczyźni); nadgarstki, łokcie, palce, presety dłoni.
   - *Ruch:* fizyka v2 (turbulencja, bezwładność ciała), wejście flyera do tunelu od drzwi, gesty (machanie
     do widza).
   - *Dane:* wybór awatara zapisany w Torze, żeby widz publicznego playera widział tę samą postać.
2. **Samolot, otwarcie spadochronu i odlot** — dużo później.

Pozostałe, poza działami: **realistyczne niebo** w przeglądarce (w toku od 2026-10-10: własny teren Podhala teraz,
Google 3D Tiles później jako drugie źródło; wzorzec wyglądu = filmy „Carving nad Podhalem”), Sekwencja (łączenie
torów przejściami), przepływ powietrza, wersja EN (spec i plan gotowe, bez kodu), treści, potwierdzenie decyzji
eksportu wideo, **sesja UX/UI menu, panelu bocznego i biblioteki** (pkt 8) oraz **publikacja w panelu admina**
elementów widocznych na stronie (pkt 9) i **układanie pozycji ze zdjęcia** (pkt 10).

## Część 2 — Strona internetowa

Zamienia widzów w klientów. Przed startem: osobna, dłuższa dyskusja
projektowa.

**Marka — ustalone 2026-09-21.** Nadrzędna marka to **Made4**; `made4.pl` to
jej strona i to ona stoi w korzeniu domeny. **Tunnel.lab jest pod nią** —
podstrona `/lab`, jedno z narzędzi Made4, a nie osobny byt. Strona
przedstawia się jako Made4 i dopiero niżej wspomina tunnel.lab.

**Zmiana układu — DECYZJA właściciela 2026-10-11, sprawdzona na MyDevil;
migracja idzie na początku pracy nad stroną marketingową (etap 6), nie
wcześniej; do tego czasu studio zostaje pod `/lab/`:** strona zostaje na
`made4.pl`, studio przechodzi z `/lab/` na
`app.made4.pl` (`APP_BASE=/`). Sprawdzone na koncie `rkjo` (s84), tylko
odczyt: strefa DNS jest na `dns1/dns2.mydevil.net` i ma już wildcard
`* CNAME made4.pl`, więc `app.made4.pl` wskazuje na web84 bez zmian w DNS;
dokumentacja MyDevil potwierdza subdomenę jako osobną stronę typu python
(`devil www add app.made4.pl python …`) i certyfikat Let's Encrypt per
domena (`devil ssl www add <IP> le le app.made4.pl`). Zostaje do zrobienia:
druga aplikacja Passenger z własnym venv, `.env` i bazą (albo wspólna baza),
`SESSION_COOKIE_DOMAIN=.made4.pl`, `ALLOWED_HOSTS`/`CSRF_TRUSTED_ORIGINS`,
drugi cel rsync w `ci.yml`, ścieżki `/lab` w kodzie i e2e, przekierowanie
`made4.pl/lab/` → `app.made4.pl`. Google OAuth (dziś odłożony) dopiero po
zmianie. Nic na produkcji nie zostało ruszone.

**Otwarte:** czy kupić osobną domenę pod sam tunnel.lab i przenieść tam
studio, gdy narzędzie dojrzeje. Dzisiejszy układ tego nie blokuje i nie jest
decyzją na zawsze — przedrostek frontu siedzi w zmiennej `APP_BASE`, więc
przeprowadzka to zmiana konfiguracji, nie kodu. Warto to wiedzieć, zanim
wróci pytanie „czy się nie zablokowaliśmy”.

1. **O instruktorze i szkole** — kim jest, oferta coachingu, zajęcia
   (w tym dla dzieci), zapisy.
2. **Rezerwacje i kontakt** — zapisy na zajęcia i coaching; komunikator
   (WhatsApp do uwzględnienia).
3. **Blog/vlog z wizualizacjami** — uproszczony, publiczny odtwarzacz
   przebiegów z Tunnel.lab: bez edycji, tylko odtwarzanie, pauza
   i przewijanie w obie strony, z przełącznikiem widoku
   tunel ↔ skok spadochronowy.
   Doprecyzowanie 2026-10-10: na stronie TYLKO przeglądanie i
   uruchamianie playera (bez edycji) — to jedyny sposób użycia na telefonie
   (edycja zostaje desktopowa). Widoczne są wyłącznie elementy oznaczone
   w panelu admina (Część 1, punkt 9): Pozycje, Tory, Figury, Sekwencje.
   Odwiedzający może uruchomić player, zmienić scenerię, kamerę i awatary.
4. **Widok z drzwi** (AR poziom 0, dodane 2026-10-13) — kod QR przy tunelu otwiera publiczny player
   w trybie „z drzwi”: wirtualna komora w skali 1:1 tego tunelu, a telefon działa jak okno —
   rozglądasz się żyroskopem, bez kamery i bez śledzenia. Pokazuje flyera, linie sędziowskie, Ring
   i tor figury w miejscu, w którym stoisz. Wymaga wymiarów komory partnera (dziś stałe w
   `dimensions.js`) i publicznego playera (etap 6). 1–2 sesje, niska pewność. Rozwinięcie
   (kamera, znacznik, pełne AR): `docs/pomysly.md`.

## Część 3 — Social media (Instagram / TikTok / Facebook)

Filmy instruktażowe renderowane wg scenariusza.

1. **Scenariusze wideo** — np. flyer wlatuje do tunelu albo spada
   ze spadochronem w tej samej pozycji.
2. **Montaż** — voiceover instruktora plus muzyka.
3. **Pipeline publikacji** — od przebiegu w Tunnel.lab do gotowego
   posta; opisy formacji, szablony, harmonogram.

## Etapy realizacji i koszt w sesjach (układ z 2026-10-10)

Sesja = jeden zamknięty przebieg pracy z handoffem (kilka godzin; z pełnym e2e
lokalnie ~30 min i PR z base `main`). Liczby to **szacunki**, nie pomiary —
zakres ±1 sesja na etap, doprecyzowywany na starcie etapu (plan mode, 10 pytań).

| Etap | Zakres | Sesje | Uwagi |
|------|--------|-------|-------|
| 0 | **ZROBIONE 2026-10-11:** merge poprawek ładowania awatarów. Szlify z PR #22 **zawieszone** (PR zostaje draftem, bez terminu) | — | wrócą po wydaniu 1, jeśli właściciel zechce |
| 1 | Zespoły i działy: wielu flyerów 1/2/4 + działy jako dane | — | **BYŁO ZROBIONE** (wielu flyerów 2026-09-14, tabela działów 2026-09-23) — wiersz z 10.10 wyceniał gotową pracę; stwierdzone 2026-10-12 na starcie etapu, właściciel potwierdził zamknięcie. Dopisany brakujący test e2e Figury 4-way |
| 2 | Nawigacja i publikacja: sesja UX/UI menu i biblioteki (1 projekt + 1–2 wdrożenie; tu też przeglądanie biblioteki po działach), panel admina „dostępne na stronie”, awatar i scena zapisane w danych (Tor czy miejsce w Figurze — do rozstrzygnięcia: jeden Tor bywa wspólny dla kilku miejsc) | 4–5,5 | **Układ studia zbudowany 12.10 (gałąź, przed PR)**; zostaje panel admina „dostępne na stronie” oraz awatar i scena w danych |
| 3 | Realistyczne niebo, wariant B (teren i niebo → chmury → telefon i wydajność) | 3–4 | **ZROBIONE 2026-10-11 (PR #24, scalenie zatwierdzone przez właściciela):** teren, niebo, chmury z przełącznikiem „Chmury”, podpisy źródeł danych. Zostaje obejrzenie na prawdziwym telefonie (krok 5 wydania 1); Google A odłożony na później |
| 4 | Pozycja ze zdjęcia → **Pozycja z filmu**: research ZROBIONY 2026-10-31 (`docs/research-pozycje-z-wideo.md`), plan `docs/superpowers/plans/2026-10-31-analiza-wideo.md`; etap 1 katalog z filmów, etap 2 film klienta obok wzorca | 4–6 | **Etap 1 na gałęzi `claude/analiza-wideo` (bez PR):** narzędzia, import szkiców, pętla zamknięta (D2: zostaje 2D) i zakładka „Wideo” (wariant C, 2026-11-04); czekają filmy IBA (Task 7) i zgoda na PR |
| 5 | Sekwencje (3–5) + przepływ powietrza (2–3) | 5–8 | Sekwencje dopiero po UX/UI |
| 6 | Made4: migracja studia na `app.made4.pl` (1–2, na starcie; DNS gotowy — Passenger, SSL, cookie, CI, ścieżki, e2e) + dyskusja projektowa (1) + O instruktorze, rezerwacje, blog z playerem (3–5) | 5–8 | player publiczny reużywa etap 2; migracja przed publicznymi linkami |
| 7 | Social: scenariusze, montaż, pipeline publikacji | 3–4 | filmy z Blendera i eksport wideo już są |
| 8 | Widok z drzwi: QR przy tunelu → wirtualna komora w skali 1:1, rozglądanie się żyroskopem (AR poziom 0; Część 2, pkt 4) | 1–2 | po publicznym playerze (etap 6); potrzebne wymiary komory partnera i miejsce na kod QR |
| później | Samolot, spadochron, odlot (4–6); wersja EN (1–2, spec gotowy) | — | niezależne, bez pośpiechu |
| pomysł | Trener rund i gra mobilna (Część 4); konsorcjum badawcze i fundusze UE (Część 5) | zob. Części 4–5 | zapisane 2026-10-13, bez terminu; po wydaniu 1 i pilotażu w tunelu |
| ciągłe | Treści: pozycje i figury wg IBA/FAI | poza budżetem | tempo wyznacza wiedza właściciela, nie kod |

**Sumy (stan 2026-10-12, po zdjęciu etapu 1 i nieba B):** przed stroną
(etap 2 + QA + bramka) ≈ 5,5–7 sesji; z etapem 6 (strona i migracja)
wydanie 1 ≈ 10,5–15. Po nim etapy 4, 5, 7, 8 ≈ 11–17; całość ≈ 22–32 (bez
„później”).

**Koszty poza sesjami:** rdzeń nie wymaga wydatków. Tripo: zostało 20 kr. (nowe
modele tylko po dokupieniu). Wariant A nieba: klucz Map Tiles API, 1000 sesji
korzenia/mies. za darmo, dalej ~6 USD/1000, logo Google. Made4: ewentualna
osobna domena (otwarte, patrz Część 2).

### Wydanie 1 — zamknięcie po stronie Made4 (układ z 2026-10-11)

Wydanie 1 = studio + strona Made4 z publicznym playerem; po nim można
zacząć publikować (social, zapisy). Kolejność:

1. **Wielu flyerów 1/2/4** (etap 1) — zrobione 2026-09-14.
2. **Działy jako dane** (etap 1) — tabela zrobiona 2026-09-23; przeglądanie
   po działach wchodzi w krok 3.
3. **Sesja UX/UI menu i biblioteki** (etap 2) — **zbudowana 12.10 na gałęzi `claude/uklad-studia`, czeka na ocenę
   i PR**; zespoły
   i działy są już w modelu, więc układ jest od razu docelowy.
4. **Publikacja w adminie + awatar i scena w Torze** (etap 2).
5. **QA telefonu i wydajności publicznego playera** (1 sesja) — telefon to
   główne wejście z social; modele ~2 MB każdy plus teren nieba.
6. **Bramka przed publikacją** (0,5 sesji, część właściciela): licencja
   modeli Tripo na użycie komercyjne (w handoffie „blog, nie ToS”), brak
   twarzy i logo zawodników w modelach, dość treści (komplet belly i kilka
   torów).
7. **Etap 6: migracja na `app.made4.pl`, potem strona** → wydanie 1.

**Doprecyzowanie właściciela 2026-10-12:** sztywnego terminu nie ma i nic
z wydania 1 nie wypada. Po domknięciu układu studia (krok 3) następne jest
przejście do budowy strony i dokładki w playerze. Przeniesienie aplikacji na
inną domenę robimy, gdy powstanie www. Wtedy też dochodzi w panelu admina
oznaczanie Pozycji, Torów, Figur i Sekwencji jako widocznych dla
oglądającego (krok 4 może więc iść razem ze stroną, nie przed nią). Cel:
player jest materiałem marketingowym — ma przyciągać ludzi na stronę
i prowadzić do umawiania zajęć indywidualnych (wezwanie do działania →
formularz kontaktu). To część planu marketingowego.

Równolegle: niebo B (osobna sesja, etap 3) i treści (ciągłe) — to one,
nie liczba sesji kodowych, wyznaczają termin. Po wydaniu 1 (wydanie 2):
prototyp i wdrożenie zdjęcia (etap 4), Sekwencje i przepływ powietrza
(etap 5), social (etap 7), potem szlify awatarów, Google A, samolot,
wersja EN. Przy ciasnym budżecie ciąć od końca: Made4 w wersji minimalnej
(player, kontakt, bez bloga: ~2–3 sesje).

## Część 4 — Trener rund i gra mobilna (pomysł z 2026-10-13, bez terminu)

Cel: produkt ceniony przez społeczność skydivingu i indoor skydivingu, a nie tylko narzędzie, które
kupuje tunel. Pomysł właściciela: aplikacja na Google Play i App Store zbudowana na tym, co już jest
(szkielet, Tory, Figury, kamery sędziowskie, scenerie). Koszt do przyjęcia: dokładne narysowanie
wszystkich linii w Dynamic, FS i VFS — Figury Dynamic są na liście etapu C, FS i VFS wymagają chwytów
między flyerami (dziś bez projektu, patrz Część 1 pkt 2). Strategie dojrzewają w międzyczasie.

Analiza i kolejność: `docs/spolecznosc-i-gra.md`. W skrócie:

1. **Trener rund** (losowanie, kamery sędziowskie, „zapamiętaj rundę”, tablica zespołu) — najpierw, bo
   rozszerza to, co działa; ok. 8–13 sesji razem z opakowaniem i wpisami w sklepach (niska pewność).
2. **Gra sterowana** („poleć figurę”) — dopiero potem; wymaga modelu lotu, punktacji i sterowania
   dotykiem, ok. 15–25 sesji (niska pewność).
3. Warunki wstępne: bramka licencyjna i wizerunkowa (wydanie 1, krok 6), wersja EN, test na prawdziwych
   telefonach.
4. **AR w komorze** — poziom 0 (widok z drzwi) jest w planie: Część 2, pkt 4. Poziomy 1–2, wariant z
   zewnątrz szyby i test w terenie: `docs/pomysly.md` (sekcja 2).

Zasada „desktop do pracy, telefon do pokazu” (PRODUCT.md) dotyczy Laboratorium; gra jest osobnym
produktem. Uwaga: w niszy sama płatna aplikacja się nie spłaci (≈ 4–25 tys. USD przy 1–3% rdzenia
społeczności) — to silnik zasięgu, nie źródło przychodu.

## Część 5 — Finansowanie i badania (pomysł z 2026-10-13, bez terminu)

Pomysł właściciela: współpraca z FlySpot jako ośrodkiem badawczym i z Łukasiewicz – Instytutem Lotnictwa,
wniosek o środki UE na innowacyjną aplikację i badania nad tym, jak ciało unosi się w strudze (z
korzyścią dla bezpieczeństwa skydivingu).

Analiza: `docs/konsorcjum-badawcze-ue.md`. Werdykt: realne jako projekt do przygotowania w 12–24 mies.,
nie do wdrożenia teraz. Zawężony temat: *parametryczna baza aerodynamiczna pozycji ciała w locie
swobodnym* — ta sama fizyka zasila grę sterowaną. Kolejność: rozmowa z FlySpot (list intencyjny) →
koncepcja do ILOT → mały pilot własnym kosztem → dopiero wniosek (NCBR Ścieżka SMART, Eurostars).
Terminy, stopy i kwalifikowalność **niezweryfikowane** z regulaminami.

## Zasady pracy

- Nowy etap = nowa sesja. Start od **plan mode i 10 pytań** do
  właściciela projektu — dopiero potem implementacja.
- Każdy etap i każda sesja kończy się **pushem** oraz **handoffem** —
  krótkim dokumentem przekazania dla następnej sesji: co zrobione,
  co otwarte, od czego zacząć.
