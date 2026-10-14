# tunnel.lab / Made4 — co to jest, co potrafi i ile jest warte

Wersja robocza z 2026-10-13. Materiał do rozmowy z właścicielem; po skróceniu — do rozmów z tunelami
(np. FlySpot) i z inwestorami.

**Jak czytać liczby.** „≈” i „założenie” oznaczają szacunek, nie pomiar. Dziś nie ma jeszcze użytkowników,
klientów ani przychodu (PRODUCT.md: „Brak klientów, opinii i liczb do pokazania — nie wymyślać”) i ten
dokument tego nie ukrywa. Wycena w sekcji 7 mówi, ile warte jest **aktywo**, a nie działający biznes.

Legenda statusu:
✅ jest w kodzie na `main` · 🟡 zakładane w wersji marketingowej (do zbudowania) · 🔭 plan, bez terminu

---

## 1. W skrócie

- **Co to jest.** Przeglądarkowe studio 3D komory tunelu aerodynamicznego. Instruktor układa ciało
  (Pozycja), prowadzi je po komorze (Tor), łączy 1, 2 albo 4 flyerów (Figura) i składa rundy (Sekwencja).
  Widz to odtwarza, obraca, zwalnia i ogląda z kamer sędziowskich — także na telefonie.
- **Czym się wyróżnia.** Model danych idzie za tym, jak się naprawdę lata: orientacje i taksonomia IBA,
  dyscypliny, linie i kamery wg przepisów FAI. To nie jest ogólny edytor animacji. Edycja, odtwarzanie
  i eksport filmu są w jednym narzędziu.
- **Do czego służy.** Do briefingu, do ćwiczenia rundy poza tunelem, do materiałów na social i — po
  zbudowaniu strony — do zamiany widza w klienta (zapis na zajęcia).
- **Ile jest warte dziś.** ≈ 100–200 tys. zł jako aktywo. Z gotową stroną marketingową, ale bez trakcji:
  ≈ 150–300 tys. zł. Po 6–12 miesiącach z dowodami popytu (progi w sekcji 7): ≈ 400 tys. – 1 mln zł.
- **Dlaczego nie więcej.** Rynek jest niszowy (ponad 200 tuneli na świecie), kod dziś odtwarza się szybko,
  przychodu nie ma. Europejskie mediany pre-seed (€3–5 mln) dotyczą zespołów z trakcją i skalowalnym
  rynkiem — to nie ta kategoria.
- **Największa dźwignia.** Nie sprzedaż oprogramowania, tylko lejek do zajęć oraz pilot w jednym tunelu.

---

## 2. Co potrafi — oczami odwiedzającego (widz, flyer, rodzic, klient)

| Funkcja | Co robi odwiedzający | Status |
|---|---|---|
| Odtwarzacz lotów | Play, pauza, przewijanie w obie strony, tempo; pauza to prawdziwa stopklatka | ✅ w studiu · 🟡 publiczny |
| Kamery | Swobodna orbita, Przód / Bok / Góra oraz **Sideline i Centreline** — kamery sędziowskie stoją tam, gdzie wg przepisów | ✅ |
| Scenerie | **Tunel** (hala: Deski / Beton / Bez hali, suwak Światło) albo **Niebo** (realistyczny teren Podhala, chmury albo słoneczny dzień, podpisy źródeł danych) | ✅ |
| Postaci | 6 awatarów: tunelowi (czarny, czerwony, kobieta), skydiver i skydiverka z uprzężą, manekin | ✅ · zapis wyboru w danych 🟡 |
| Szyk | 1, 2 albo 4 flyerów, każdy z własną postacią i opóźnieniem | ✅ |
| Biblioteka | Pozycje, Tory, Figury, Sekwencje; filtr działu: Body Flight, Dynamic, FS, VFS | ✅ w studiu · 🟡 publiczna (oznaczanie w adminie) |
| Telefon | Sam player: biblioteka + odtwarzanie, bez edycji | ✅ · test na prawdziwym telefonie otwarty |
| Link do konkretnego lotu | Wklejenie w social albo wiadomość, ten sam lot otwiera się u adresata | 🟡 (rekomendacja) |
| Wezwanie do działania | Pod playerem: „Chcę tak polatać” → formularz kontaktu | 🟡 |
| Wstępna rezerwacja | Wybór rodzaju zajęć i terminu z dostępnych okien; potwierdza instruktor | 🟡 |
| Kontakt | WhatsApp, Instagram | ✅ (strona-zapowiedź) |
| Wersja angielska | Interfejs i strona po angielsku | 🔭 (spec gotowy, 1–2 sesje) |

---

## 3. Co potrafi — studio dla instruktora

| Obszar | Zakres | Status |
|---|---|---|
| **Pozycja** (ciało) | 27 suwaków w czterech partiach (Ciało, Tors i głowa, Ramiona, Miednica i nogi), chwytanie kończyn w scenie, blokada symetrii, pełny obrót stawu (trzy kąty), podwinięcie miednicy, cofanie i ponów. 25 Pozycji bazowych w katalogu | ✅ |
| **Tor** | Waypointy w komorze, gładka krzywa, wzorce (carving, orbita pionowa Eagle / Reverse Eagle, linie proste, turn), zwrot ciała jako tryb („do środka”, „do ściany”, „wzdłuż toru”), zmiana sylwetki w locie | ✅ |
| **Żywy ruch** | Wiatr i turbulencja (drgania luźnych części), bezwładność lotu — pęd wynosi flyera szeroko na zakrętach | ✅ |
| **Figura** | 1 / 2 / 4 flyerów, dział, kod Figury, „za liderem” (jeden Tor, opóźnienie) | ✅ |
| **Sekwencja i generator rund** | Losowanie z Puli wg dyscypliny i liczby flyerów, układanie rundy z przejściami, ostrzeżenia „nie zdąży”. *Status do potwierdzenia na produkcji — plan.md jest w tym miejscu nieaktualny* | ✅ |
| **Eksport wideo** | MP4 (H.264, 30 kl./s), pion 1080×1920 albo poziom 1920×1080; render deterministyczny, w kadrze bez uchwytów edytora. Wymaga Chrome lub Edge. Bez dźwięku — montaż i voiceover poza aplikacją | ✅ |
| **Przepisy w modelu** | Komora 4,267 m (14 stóp, wzorzec zawodniczy); linie Sideline (start zielona, przeciwna niebieska), Centreline, dwa Ringi 2 m — wg FAI 2.5–2.7 | ✅ |
| **Zespół i prawa** | Konta zakłada właściciel w panelu admina; logowanie hasłem albo Google (tylko łączy z istniejącym kontem); role i grupy; każdy edytuje wyłącznie własne rekordy, cudze kopiuje do siebie | ✅ |
| **Jakość** | 252 testy jednostkowe frontu, 234 testy serwera, 74 scenariusze e2e; weryfikator pozycji (geometria, symetria, retarget — 0,000° błędu); CI blokuje wdrożenie przy czerwonym teście | ✅ |
| **Pozycja ze zdjęcia** | Zdjęcie flyera → punkt wyjścia do pozycji (nie gotowa pozycja: granice metody opisane w planie) | 🔭 |
| **Przepływ powietrza** | Widok strug omijających ciało — edukacyjny i pokazowy | 🔭 |
| **Samolot, otwarcie spadochronu** | Pełny skok, nie tylko swobodne spadanie | 🔭 (dużo później) |

---

## 4. Korzyści wg odbiorcy

| Odbiorca | Problem dziś | Co dostaje | Jak to zmierzyć |
|---|---|---|---|
| **Widz, początkujący flyer, rodzic** | Nie wie, co instruktor ma na myśli; nie widzi, co jest możliwe; boi się nieznanego | Zobaczy każdą pozycję i figurę z każdej strony, w swoim tempie, przed pierwszym lotem | Odtworzenia playera, zapisy na zajęcia |
| **Zawodnik i zespół (Dynamic, FS, VFS)** | Runda do wykucia, a minuty w tunelu kosztują; trudno „zobaczyć” figurę z kamery sędziowskiej | Losowanie rundy, odtwarzanie z kamer Sideline / Centreline, ćwiczenie w domu | Użycie generatora rund, powroty |
| **Instruktor, coach** | Briefing „na migi” na ziemi; film na social robi się godzinami | Wspólna biblioteka, film z deterministycznego renderu w kilka minut, materiał pod voiceover | Liczba filmów, czas przygotowania briefingu |
| **Made4 / właściciel** | Marka i zapisy zależą od zasięgu na social | Jeden materiał marketingowy, który zamienia widza w rezerwację; dane o tym, co ludzi interesuje | Kontakty i potwierdzone rezerwacje z playera |
| **Operator tunelu (FlySpot lub inny)** | Klient jednorazowy nie wraca; briefing zjada czas; trudno pokazać, co po pierwszym locie | Narzędzie do sprzedaży „co dalej” (szkolenia, pakiety), do briefingu i do wydarzeń; możliwość marki własnej | Rezerwacje po wejściu z playera, powroty klientów |
| **Organizator zawodów** (np. Polish Open) | Publiczność nie rozumie rund; sędziowie i widzowie patrzą z różnych miejsc | Wizualizacja rundy z kamer sędziowskich, wspólny język figur | Zasięg materiałów, zaangażowanie widzów |
| **Inwestor, partner strategiczny** | Trudno ocenić, co jest realne, a co obiecane | Działający produkt, model danych zgodny z przepisami, niski koszt utrzymania, jasno nazwane luki (sekcja 8) | Progi z sekcji 7 |

**Wartość dla operatora — przykład liczbowy (ilustracja, nie prognoza).** Pakiet 2 lotów dla początkującego
kosztuje u FlySpot od 319 zł. Jeśli odtwarzacz i jego wezwanie do działania przyprowadzą 20 dodatkowych
rezerwacji miesięcznie, to ≈ 6,4 tys. zł miesięcznie, czyli ≈ 77 tys. zł rocznie przychodu operatora.
Operator nie liczy mnożnika od oprogramowania — liczy, ile z tego chce zapłacić za sprawdzony kanał.

**Wartość dla właściciela — wzór.** Dodatkowe zapisy na zajęcia miesięcznie × cena zajęć × marża × 12.
Ceny zajęć zna właściciel; tu ich nie zgaduję.

---

## 5. Strona marketingowa — zakładana wersja (🟡, do zbudowania)

Założenie z zadania: strona z analityką wejść, kontaktem i wstępną rezerwacją terminu, **bez płatności**.
Poniżej proponowany zakres; plan.md liczy minimalne Made4 (player, kontakt, bez bloga) na ≈ 2–3 sesje,
a pełne na 5–8 sesji razem z migracją studia na `app.made4.pl` i dyskusją projektową (etap 6).

**Strony.** Główna · Loty (publiczna biblioteka z filtrem działu i playerem) · O instruktorze i szkole
(w tym zajęcia dla dzieci) · Oferta i zajęcia · Rezerwacja i kontakt · Blog z wizualizacjami ·
Dla tuneli (osobna, krótka strona B2B: pilot, marka własna, kontakt) · wersja EN.

**Wstępna rezerwacja (bez płatności).**
1. Wybór rodzaju zajęć: indywidualne, grupa, dzieci, zespół.
2. Wybór terminu z okien dostępności ustawionych przez właściciela w panelu admina (najprościej,
   mieści się w obecnym stosie Django; kalendarz Google jako opcja).
3. Imię, kontakt, poziom, zgoda (przy dzieciach — opiekuna).
4. Status „wstępna”; potwierdza instruktor przez WhatsApp lub e-mail. Zabezpieczenie przed spamem
   (limit zgłoszeń, pole-pułapka) — logowanie ma już ograniczanie prób, wzorzec jest.

**Analityka — co mierzyć.** Lejek: wejście → odtworzenie playera → kliknięcie wezwania → wysłany
formularz → potwierdzona rezerwacja → zajęcia odbyte. Zdarzenia: `player_start`, `scene_change`,
`camera_change`, `avatar_change`, `cta_click`, `contact_submit`, `booking_request`,
`booking_confirmed` (po stronie serwera). Źródło wejścia przez znaczniki UTM z social. Narzędzie
bez cookies (np. Plausible lub Umami) — unika banera zgód i jest mniej inwazyjne; to rekomendacja,
nie decyzja.

To właśnie ten lejek zamienia dokument w obronną wycenę: bez niego każda rozmowa z tunelem
i inwestorem opiera się na obietnicy.

---

## 6. Rynek i konkurencja

**Wielkość.** Ponad 200 tuneli na świecie (stan 2025, [Popular Science](https://www.popsci.com/science/indoor-skydiving-championship-2025/));
starsze, niedatowane zestawienie mówi o 164, z czego 95 dostępnych publicznie i 33 w Europie
([indoorskydiving.world](https://indoorskydiving.world/?p=13736)). Największy producent iFLY podaje 93 uruchomione
tunele ([Blooloop](https://blooloop.com/play/news/ifly-global-expansion/)). Grupa FlySpot ma tunele w Warszawie, Katowicach,
Wrocławiu i Gdańsku ([National Geographic Traveler](https://www.national-geographic.pl/traveler/kierunki/polskie-imperium-aerodynamiczne-swietuje-12-lat-sprawdzilem-jak-dziala-tunel-ktory-oszukal-grawitacje/)).

**Rynek indoor skydivingu — raporty się nie zgadzają.**

| Źródło | Szacunek |
|---|---|
| [Market Intelo](https://marketintelo.com/report/indoor-skydiving-market) | ≈ 0,5 mld USD (2025) → ≈ 1,1 mld USD (2034), CAGR 9,2% |
| [Deep Market Insights](https://deepmarketinsights.com/report/skydiving-market-research-report) | segment indoor 10–12% z 2,3 mld USD ⇒ ≈ 230–276 mln USD |
| [Verified Market Research](https://www.verifiedmarketresearch.com/product/indoor-skydiving-market/) | 52,78 mld USD (2024) — **odrzucam**: o rząd wielkości powyżej reszty i niezgodne z liczbą tuneli |

Wniosek: przyjmuję rząd wielkości **≈ 0,25–0,5 mld USD rocznie** dla całego rynku usług. To rynek
operatorów tuneli, nie oprogramowania. Raporty są płatnymi opracowaniami; nie sprawdzałem ich metodyki.

**Rynek dla samego narzędzia (SAM, wyliczenie własne).** ≈ 200 tuneli × 300–800 zł miesięcznie za licencję
(założenie, to samo co w sekcji 7) = 200 × 3 600–9 600 zł ≈ 0,7–1,9 mln zł rocznie (≈ €170–450 tys. przy
kursie 4,3 zł/€), i to przy 100% penetracji. Realny SOM w pierwszych latach to kilka tuneli (sekcja 7).
To rynek na niszowy biznes i silne narzędzie marketingowe, nie na skalowalny startup.

**Konkurencja — zweryfikowana u źródła.**

| | Dynamic Flying Compulsories | tunnel.lab |
|---|---|---|
| Cena | 9,99 USD, jednorazowo ([App Store](https://apps.apple.com/app/id1582163347)) | wersja marketingowa: za darmo dla widza |
| Zakres | Dive pool Dynamic 2-way i 4-way: wybór wzorca, losowanie, 1 / 2 / 4 flyerów, kamery sędziowskie i z góry, tempo ([Skydive Mag](https://www.skydivemag.com/new?p=39191)) | Pozycje, Tory, Figury, Sekwencje; wszystkie dyscypliny; edycja i własne materiały |
| Własne treści | Nie — stały zestaw wzorców | Tak — instruktorzy budują własną bibliotekę |
| Eksport wideo | Nie stwierdziłem | Tak |
| Język | Angielski | Polski (EN planowany) |
| Aktualność | Ostatnia aktualizacja 20.04.2022, wersja 7 | Rozwój ciągły, 404 commity od 2026-09-08 |
| Platforma | iOS / Android (aplikacja natywna, 249,5 MB) | Przeglądarka |
| Sygnały popytu | W App Store za mało ocen, by pokazać średnią | Brak (jeszcze nie opublikowane) |

Rzetelna ocena: autor zrobił jedną rzecz i zrobił ją dobrze — to potwierdza, że instruktorzy płacą za
wizualizację dive pool. Jednocześnie pokrywa **wyłącznie Dynamic**, wygląda na nieaktualizowany od 2022 r.,
a niska liczba ocen sugeruje mały zasięg. Zagrożenie: niska bariera wejścia i możliwość aktualizacji
w dowolnej chwili. Szansa: Body Flight Positions (belly, back, sit, head-down), figury FS i VFS oraz własna
biblioteka — tego w znalezionych źródłach nie ma. Nie znalazłem też aplikacji ani platformy od iFLY, Windoor
czy Hurricane Factory do szkolenia lub rezerwacji; to wynik wyszukiwania, nie dowód nieistnienia.

---

## 7. Wycena rynkowa

### Granice metody (powiedziane z góry)

Nie ma przychodu, użytkowników ani transakcji porównywalnych, więc **nie da się wycenić „firmy”**.
Wyceniam aktywo trzema sposobami i pokazuję, gdzie się schodzą. Dwa z nich opierają się na założeniach,
które właściciel powinien skorygować własnymi danymi (cena zajęć, rozmowy z tunelami).

### Podejście 1 — koszt odtworzenia (górna granica dla samego kodu)

Ile kosztowałoby odtworzenie przez zespół zewnętrzny bez narzędzi AI (szacunek własny, tygodnie pracy
po 40 godzin):

| Moduł | Tygodnie |
|---|---|
| Silnik 3D: szkielet, retarget na model, chwytanie kończyn, tor lotu, wiatr i bezwładność | 8–12 |
| Studio: biblioteka, Pozycje / Tory / Figury / Sekwencje, szyk 1/2/4, generator rund, cofanie, układ | 8–10 |
| Backend: Django, DRF, role, admin, import, schematy, deploy, CI | 4–6 |
| Sceneria: hala, niebo z terenem, chmury, eksport wideo, pipeline Blendera | 6–8 |
| Awatary: pipeline Tripo → rig → silnik, 6 modeli | 2–3 |
| Testy i weryfikacja | 3–4 |
| Ekspertyza domenowa: przepisy FAI i taksonomia IBA przełożone na model danych | 3–5 |
| **Razem** | **34–48** |

34–48 tygodni ≈ 1 360–1 920 godzin. Przy 120–180 zł/h (założenie; senior frontend B2B to 20–32 tys. zł netto
miesięcznie wg [Freenance](https://freenance.io/zawody/zarobki-developer-2026-frontend-backend-fullstack-polska-stack-rust-go-typescript/),
czyli ≈ 120 zł/h netto — fakturowo więcej) wychodzi **≈ 160–350 tys. zł**.

Ta liczba jest sufitem i szybko się kurczy. Całe obecne studio powstało w około pięć tygodni
(404 commity, 2026-09-08 → 2026-10-13, ok. 38 tys. linii wraz z testami). Konkurent z narzędziami AI
odtworzy kod taniej, więc przyjmuję **połowę: ≈ 80–175 tys. zł** jako wartość samego kodu.
Kod nie jest fosą. Fosą jest model danych zgodny z przepisami, treści zweryfikowane przez instruktora,
marka i relacje.

### Podejście 2 — dochód przyszły (to, co dopiero trzeba zrobić)

Przyjęte założenia na drugi rok po starcie wersji marketingowej (wszystkie to **założenia**):

| Segment | Założenie | Przychód roczny |
|---|---|---|
| Tunele (B2B): player, marka własna, biblioteka dla ich instruktorów | 3–8 tuneli × 300–800 zł/mies. | ≈ 11–77 tys. zł |
| Instruktorzy i zespoły (konto pro: prywatna biblioteka, eksport wideo) | 40–200 płacących × 25–40 zł/mies. | ≈ 12–96 tys. zł |
| **Razem** | | **≈ 23–173 tys. zł** |

Mnożnik dla małych, bootstrapowych SaaS poniżej 1 mln USD ARR: ≈ 2,5–4× przychodu
([przewodnik 2026 oparty o oferty Acquire.com, MicroAcquire, Flippa](https://beancount.io/blog/2026/07/11/bootstrapped-saas-valuation-multiples-2026-acquire-com-indie-founders-guide);
niżej, przy zależności od właściciela: [Livmo](https://livmo.com/blog/micro-saas-valuation/)).
⇒ ≈ 58–690 tys. zł **za dwa lata, pod warunkiem że założenia się spełnią**. Dziś ARR = 0, więc to jest
wartość warunkowa, nie obecna. Pozostały przychód właściciela (zajęcia) nie wchodzi do tej tabeli — to
osobny biznes, który narzędzie napędza.

### Podejście 3 — wartość strategiczna (dla tunelu, nie mnożnik)

Operator nie kupuje „oprogramowania wartego X razy ARR”. Płaci za kanał, który przyprowadza klientów
i skraca briefing. Przykład w sekcji 4: ≈ 77 tys. zł przychodu rocznie na 20 rezerwacji miesięcznie.
Jeśli operator uzna, że kanał działa, rozsądna opłata to ułamek tej kwoty — stąd założenie 300–800 zł
miesięcznie wyżej. Tej wartości nie da się pokazać bez pilotażu.

### Wynik

| Scenariusz | Wartość | ≈ w € | Skąd |
|---|---|---|---|
| **A. Dziś** — studio, wizytówka, zero użytkowników i przychodu | **100–200 tys. zł** | 23–47 tys. | Podejście 1 (kod 80–175 tys.) + model danych i treści + awatary |
| **B. Wersja marketingowa gotowa, bez trakcji** (założenie z zadania) | **150–300 tys. zł** | 35–70 tys. | A + koszt odtworzenia strony, rezerwacji i analityki (zespół bez AI: ≈ 6–10 tyg., ≈ 30–70 tys. zł, czyli 130–270 tys. łącznie) + niewielka premia za możliwość pokazania lejka |
| **C. Po 6–12 mies. z dowodami popytu** | **400 tys. – 1 mln zł** | 93–233 tys. | Podejście 2 po spełnieniu progów; górna część tylko z partnerem strategicznym |

**Dlaczego B jest tylko trochę wyższe niż A.** Kupujący bez danych kupuje dalej aktywo, nie biznes.
Strona zwiększa wartość głównie przez to, że pozwala uzyskać dane — a dopiero dane przesuwają wycenę.

**Proponowane progi przejścia do C** (do skorygowania przez właściciela):
- ≥ 3 tunele lub organizatorzy w pilotażu, w tym ≥ 1 płacący albo z listem intencyjnym;
- ≥ 3 000 unikalnych odtworzeń playera miesięcznie;
- odtworzenie → kontakt ≥ 1–2% (≥ 30–60 kontaktów miesięcznie);
- ≥ 10 potwierdzonych wstępnych rezerwacji miesięcznie;
- licencje i wizerunek modeli zamknięte (sekcja 8).

**Czego ta wycena nie obejmuje.** Wartości marki Made4 ani osoby instruktora; wartości zajęć, które
narzędzie przyprowadzi (osobny rachunek właściciela); kosztu czasu właściciela na treści.

**Dlaczego nie €3–5 mln.** Europejskie mediany wyceny pre-seed to ≈ 3,3 mln USD
([Equidam H1 2026](https://www.equidam.com/?p=32211)) i ≈ €3,3 mln ([Seedblink, dane za 2024](https://seedblink.com/blog/understand-what-drives-your-pre-seed-valuation-and-how-to-get-it-right)),
a pre-seed razem z seedem ≈ €5 mln ([Development Corporate, Q3 2025](https://developmentcorporate.com/?p=6810)).
Żadne z tych źródeł nie wydziela firm bez przychodu. To wyceny rund venture dla zespołów z trakcją i rynkiem,
który udźwignie fundusz. Rynek tuneli (sekcja 6) nie daje takiej skali. Jeśli ktoś pokaże taką liczbę,
to jest pytanie o inną firmę.

---

## 8. Ryzyka i luki (to zobaczy kupujący w due diligence)

| Ryzyko | Opis | Jak zamknąć |
|---|---|---|
| **Zero trakcji** | Brak użytkowników, klientów, opinii | Publiczny player, analityka, pilot (sekcja 9) |
| **Licencje modeli** | Modele z Tripo — prawa komercyjne przy koncie API; w handoffie notatka „blog, nie ToS”; Mixamo X Bot — darmowy w gotowym produkcie, zakaz odsprzedaży surowych plików | Bramka przed publikacją (plan.md, wydanie 1, krok 6): przeczytać ToS, zapisać wynik |
| **Wizerunek** | Awatary powstały ze zdjęć z zawodów; kask to Cookie G35 z modelu ze zdjęcia produktu — kwestia wzoru i znaku producenta | Brak twarzy i logo zawodników; ocena prawna użycia kasku albo neutralny wzór |
| **Konkurent** | Dynamic Flying Compulsories — tani, ale nieaktualizowany od 2022 r.; bariera wejścia niska | Szerszy zakres (Body Flight, FS, VFS), własna biblioteka, EN |
| **Niski sufit rynku** | Kilkaset tuneli, rynek narzędzi kilkaset tysięcy euro rocznie przy pełnej penetracji | Traktować jako narzędzie marketingowe i niszowy biznes, nie venture |
| **Zależność od jednej osoby** | Treści, marka i wiedza domenowa u właściciela; kod rozwijany z AI | Dokumentacja jest (README, plan, handoff); zespół instruktorów w bibliotece |
| **Treści** | 25 Pozycji bazowych, część to szkice kątów, nie pomiar; lista ≈ 60 Figur do nagrania (etap C). Ile Figur jest w bazie produkcyjnej — do uzupełnienia przez właściciela | Komplet belly + kilkanaście Figur Dynamic jako minimum do pokazania |
| **Platforma** | Eksport wideo tylko Chrome / Edge (WebCodecs); edycja tylko desktop i tablet; Niebo na prawdziwym telefonie nieprzetestowane | QA telefonu przed publikacją (plan, krok 5) |
| **Obciążenie z social** | Modele 2–3 MB × 6 oraz ≈ 12 MB danych nieba na hostingu współdzielonym | Test obciążenia, CDN lub kompresja przed kampanią |
| **Prywatność** | Formularze z danymi kontaktowymi, zajęcia dla dzieci (zgody opiekunów), analityka | Polityka prywatności, zgody, analityka bez cookies |
| **Język** | Interfejs tylko po polsku | Wersja EN (1–2 sesje, spec gotowy) |

---

## 9. Co podnosi wartość — kolejność wg „wpływ na wycenę / wysiłek”

1. **Pilot w jednym tunelu** (rozmowa z FlySpot albo mniejszym operatorem; krótki list intencyjny).
   Największy skok wartości, najmniejszy koszt techniczny. Do rozmowy wystarczy publiczny player
   i ta strona z sekcji 4.
2. **Publiczny player + wezwanie do działania + analityka** — minimalne Made4, ≈ 2–3 sesje wg planu.
3. **Wstępna rezerwacja** (bez płatności) — domyka lejek i daje mierzalną konwersję.
4. **Treści**: komplet belly i kilkanaście Figur Dynamic. Bez nich player jest pusty — to tempo
   właściciela, nie kodu.
5. **Bramka licencyjna i wizerunkowa** — musi być przed pierwszą publikacją.
6. **Wersja EN** — otwiera ponad 200 tuneli, a nie kilka w Polsce.
7. **Marka własna i wymiary komory per tunel** (white-label) — dopiero gdy pilot o to poprosi.
   Dziś wymiary są stałymi w kodzie (`dimensions.js`), nie konfiguracją w adminie.

**Czego nie robić teraz:** nie szukać funduszu venture; nie dodawać płatności przed dowodem popytu;
nie rozbudowywać silnika (przepływ powietrza, samolot) przed pilotem.

---

## 10. Założenia i źródła

**Założenia własne (do skorygowania):** kurs 4,3 zł/€; stawka 120–180 zł/h; 34–48 tygodni pracy
odtworzeniowej; przychód 300–800 zł/mies. od tunelu i 25–40 zł/mies. od płacącego instruktora;
3–8 tuneli i 40–200 płacących w drugim roku; połowa kosztu odtworzenia jako wartość kodu.

**Stan kodu (z repozytorium, 2026-10-13):** 404 commity od 2026-09-08; ≈ 24,3 tys. linii frontu,
≈ 5,4 tys. serwera, ≈ 3,5 tys. skryptów, ≈ 2,3 tys. narzędzi, ≈ 2,9 tys. e2e; 252 + 234 + 74 testy;
6 awatarów; 25 Pozycji bazowych; produkcja: made4.pl (MyDevil, Passenger), wdrożenie z CI.

**Źródła zewnętrzne:**
[Popular Science — liczba tuneli](https://www.popsci.com/science/indoor-skydiving-championship-2025/) ·
[indoorskydiving.world](https://indoorskydiving.world/?p=13736) ·
[Blooloop — iFLY](https://blooloop.com/play/news/ifly-global-expansion/) ·
[Market Intelo](https://marketintelo.com/report/indoor-skydiving-market) ·
[Deep Market Insights](https://deepmarketinsights.com/report/skydiving-market-research-report) ·
[Verified Market Research](https://www.verifiedmarketresearch.com/product/indoor-skydiving-market/) ·
[App Store — Dynamic Flying Compulsories](https://apps.apple.com/app/id1582163347) ·
[Skydive Mag — opis aplikacji](https://www.skydivemag.com/new?p=39191) ·
[National Geographic Traveler — grupa FlySpot](https://www.national-geographic.pl/traveler/kierunki/polskie-imperium-aerodynamiczne-swietuje-12-lat-sprawdzilem-jak-dziala-tunel-ktory-oszukal-grawitacje/) ·
[FlySpot — pakiet 2 lotów](https://www.flyspot.com/en/robocze/beginners-training/package-of-2-flights-for-adult/) ·
[Equidam H1 2026](https://www.equidam.com/?p=32211) ·
[Seedblink](https://seedblink.com/blog/understand-what-drives-your-pre-seed-valuation-and-how-to-get-it-right) ·
[Development Corporate](https://developmentcorporate.com/?p=6810) ·
[Mnożniki bootstrapowych SaaS 2026](https://beancount.io/blog/2026/07/11/bootstrapped-saas-valuation-multiples-2026-acquire-com-indie-founders-guide) ·
[Livmo — micro SaaS](https://livmo.com/blog/micro-saas-valuation/) ·
[Freenance — zarobki 2026](https://freenance.io/zawody/zarobki-developer-2026-frontend-backend-fullstack-polska-stack-rust-go-typescript/)

**Czego nie sprawdziłem:** metodyki raportów rynkowych; aktualnego stanu aplikacji konkurenta w Google
Play; cennika FlySpot za minutę lotu (tylko pakiet od 319 zł); liczby Figur w bazie produkcyjnej;
wyglądu Nieba na prawdziwym telefonie.
