# Pomysły i potencjalne rozwoje

Stan: 2026-12-26. Rejestr rzeczy, które warto rozważyć, ale **nie mają terminu ani zobowiązania**.
`docs/plan.md` to decyzje, ten plik to kandydaci. Analizy, z których pochodzą wpisy:
`docs/funkcje-i-wartosc.md`, `docs/spolecznosc-i-gra.md`, `docs/konsorcjum-badawcze-ue.md`.

**Jak pomysł trafia do planu.** Trzy warunki naraz: (1) służy celowi — więcej zajęć, promocja sportu,
narzędzie dla społeczności; (2) ma spełnioną bramkę z kolumny „Warunek”; (3) właściciel mówi „wrzucamy”.
Wtedy wiersz przenosi się do planu, a tutaj zostaje wpis „→ plan”.

Szacunki w sesjach (jak w planie) mają **niską pewność**. Nic stąd nie wchodzi do sum w planie.

---

## 1. Już w planie (żeby nie szukać)

| Pomysł | Gdzie |
|---|---|
| Widok z drzwi (AR poziom 0): QR przy tunelu → wirtualna komora w skali 1:1, rozglądanie się żyroskopem | plan.md, Część 2 pkt 4; etap 8 |
| Trener rund i gra mobilna (Google Play, App Store) | plan.md, Część 4 |
| Konsorcjum badawcze z FlySpot i ILOT, fundusze UE, parametryczna baza aerodynamiczna | plan.md, Część 5 |
| Pozycja ze zdjęcia | plan.md, Część 1 pkt 10; etap 4 |
| Przepływ powietrza | plan.md, Część 1 pkt 6; etap 5 |
| Samolot, otwarcie spadochronu, odlot; wersja EN | plan.md, „później”; rozwinięcie: sekcja 6 (K1–K3) |

---

## 2. AR i widok w przestrzeni (poziom 0 jest w planie)

Kontekst: analiza z rozmowy 2026-10-13. QR dobrze otwiera link, ale słabo służy do śledzenia —
do śledzenia potrzebny jest osobny, kontrastowy znacznik na płaskiej powierzchni, nie na szybie.
iPhone nie ma WebXR (wg przewodników z 2026 r.), więc pełne AR dla wszystkich to aplikacja natywna.

| ID | Pomysł | Po co | Szacunek | Warunek / ryzyko |
|---|---|---|---|---|
| **A0** | **Test w terenie**: telefon z Androidem + wydrukowany znacznik w komorze partnera, śledzenie w środku i z zewnątrz szyby | Rozstrzyga o A1–A3 za pół dnia, zanim cokolwiek się zbuduje | 0 (pół dnia) | Zgoda operatora; tunel wyłączony; **główne ryzyko to śledzenie w szklanym walcu** (odbicia, gładkie ściany, siatka podłogi) |
| **A1** | **AR przy znaczniku** (poziom 1): kamera + flyer w skali 1:1 przy znaczniku, stoisz w jednym miejscu | Briefing „stań tu, zobacz, gdzie jest ciało” bez aplikacji natywnej | 3–5 | Wynik A0; biblioteka kamerowa (AR.js lub MindAR — **stan utrzymania niesprawdzony**); na iPhonie mniejsza dokładność |
| **A2** | **Pełne AR w aplikacji** (poziom 2): chodzisz po komorze, ciało wisi w stałym miejscu | Najlepsze doświadczenie; materiał na social | 8–15 | Wynik A0; aplikacja natywna z Części 4 (ARKit / ARCore); gładkie ściany wymagają dodatkowych znaczników |
| **A3** | **AR z zewnątrz szyby**: znacznik na ścianie strefy widokowej, przez telefon flyer „lata” w komorze za szkłem | Promocja tunelu dla klientów i widzów; prostsze niż A2 (nie trzeba chodzić po komorze) | 3–5 | Wynik A0; odbicia w szkle; zgoda i miejsce na znacznik u operatora |
| **A4** | **Nakładka na prawdziwą komorę**: linie Sideline i Centreline, Ring, tor figury widoczne w realnej przestrzeni | Dla Dynamic najmocniejszy argument briefingowy: „tak wygląda snake w tej komorze” | w ramach A1 / A2 | Dokładne wymiary i orientacja komory partnera |
| **A5** | **Nagraj siebie obok flyera**: ujęcie z telefonu pod Instagram i TikTok | Bezpośrednio pod cel: promocja sportu w social media | w ramach A1 / A2 | Jakość nagrania w warunkach hali; ewentualnie osobne filtry platform (**niesprawdzone**) |
| **A6** | **Tunel przed Tobą, gdziekolwiek stoisz** (właściciel 2026-12-26): przez telefon widać wirtualny tunel w skali 1:1 w pokoju albo na parkingu, a w nim lecącego flyera | Pokazuje latanie komuś, kto nigdy nie był w tunelu; prezent, szkoła, targi | 3–6 | Nie wymaga A0, bo nic nie śledzimy w szkle. Android: WebXR w przeglądarce; iPhone: osobna droga (animowany model otwierany w podglądzie AR systemu). **Obie drogi niesprawdzone** |
| **A7** | **To samo w goglach: szyba znika** (właściciel 2026-12-26). Bez gogli stoisz przed szybą i patrzysz; w goglach szyba się rozpływa i wchodzisz do komory | Najmocniejszy moment na targi i do sali odpraw | 3–5 po A6 | Gogle do prób (np. Quest); płynność przy pełnym awatarze **niesprawdzona** |

**Zasada:** nie budować A1–A3, dopóki A0 nie da odpowiedzi. Nie budować na 8th Wall (usługa hostowana
wygaszona w 2026, silnik śledzenia w wersji otwartej tylko binarny).

---

## 3. Społeczność i nauka

| ID | Pomysł | Po co | Szacunek | Warunek / ryzyko |
|---|---|---|---|---|
| **S1** | **Link do konkretnego lotu** (adres Figury, Toru albo rundy) | Wklejenie w social, wiadomość do ucznia; jednocześnie mierzalne wejścia | 0,5–1 | Publiczny player (etap 6). Mały, wysoki zwrot — **kandydat do wydania 1** |
| **S2** | **Ścieżka nauki wg poziomów IBA**: każda umiejętność jako Pozycja + Tor + punkty nauki | Wspólny język nauki od Level 1; powód, żeby wracać | 2–4 + treści | Treści zatwierdzone przez instruktora; część Pozycji to jeszcze szkice kątów |
| **S3** | **Tablica zespołu (dirt dive)**: wspólna runda dla czterech osób, ta sama losowanka, komentarze | Rzeczywiste ćwiczenie zespołów Dynamic / FS / VFS | w ramach trenera rund | Konta zespołów; Część 4 |
| **S4** | **Trening sędziów („oceń lot”)**: ta runda z kamer, porównanie ze wzorcem | Wąska grupa, realna potrzeba; naturalny partner IBA / FAI | 3–6 | Wzorce błędów; zgoda IBA / FAI na „oficjalność” |
| **S5** | **Treści o stabilności i typowych błędach** | Edukacja, bezpieczeństwo | 2–3 + treści | **Zatwierdza instruktor lub ekspert; odpowiedzialność prawna** |
| **S6** | **Porównanie lotu klienta ze wzorcem z wideo** (właściciel 2026-10-25): (1) nagranie flyera, który leci daną pozycję wzorowo → z wideo wyciągamy kąty stawów i zapisujemy jako Pozycję-wzorzec; (2) nagranie lotu klienta → te same kąty klatka po klatce; (3) awatar klienta obok wzorca (albo nałożony) + lista różnic per staw („biodra za nisko o 15°, lewe ramię za bardzo w przód”) | Narzędzie instruktorskie: pokazuje błąd zamiast go opisywać; materiał do odprawy po locie; rozwinięcie „Pozycji ze zdjęcia” (plan, pkt 10) z jednego zdjęcia na film | 5–10 (po prototypie pkt 10) | Rozpoznawanie pozy z wideo (MediaPipe, modele SMPL) w kombinezonie, kasku, z różnymi kątami kamery — **dokładność niesprawdzona**; adapter wynik → nasz rig (`docs/szkielet-i-zakresy.md`); zakresy anatomiczne jako filtr błędnych odczytów; zgoda klienta na nagranie i przetwarzanie wizerunku (RODO). Pokrewne: S4 |

---

## 4. Partnerzy i przychody

| ID | Pomysł | Po co | Szacunek | Warunek / ryzyko |
|---|---|---|---|---|
| **B1** | **Hala i marka FlySpot w aplikacji**: hala wierna oryginałowi, logo na kombinezonach i awatarach | Promocja dla partnera; gotowa oferta pilotażowa | 1–3 | **Pisemna zgoda FlySpot** na użycie znaków; ich zdjęcia i wymiary hali |
| **B2** | **Marka własna i wymiary komory per tunel** (white-label) | Sprzedaż innym tunelom; konieczne dla A0–A4 w cudzej komorze | 3–5 | Dziś wymiary to stałe w `dimensions.js`, nie konfiguracja w adminie; tylko na prośbę pilotażu |
| **B3** | **Wizualizacja rundy na zawodach** (np. Polish Open) | Niski koszt, jeden partner, mierzalny zasięg; pierwsza referencja | 1–2 | Organizator; zgoda; kamery sędziowskie już są |
| **B4** | **Partnerstwo z producentem kasku lub kombinezonów** | Zamyka ryzyko licencyjne (kask Cookie jest dziś w awatarach bez umowy) i jest ofertą sponsorską | rozmowa | Bramka licencyjna z planu (wydanie 1, krok 6) |
| **B5** | **Widżet playera na stronie tunelu** + połączenie z jego rezerwacją | Sprzedaż „co dalej po pierwszym locie” | 3–5 | Pilot z jednym tunelem; ich system rezerwacji |
| **B6** | **Konto pro dla instruktorów** (prywatna biblioteka, eksport wideo) | Przychód od społeczności | 3–5 | Dowód popytu; plan mówi: bez płatności przed popytem |

---

## 5. Silnik i fizyka

| ID | Pomysł | Po co | Szacunek | Warunek / ryzyko |
|---|---|---|---|---|
| **F1** | **Wirtualna struga: obiekt unoszony siłami z danych fizycznych** | Przejście od rysowanych lotów do symulacji; fizyka dla gry sterowanej | po badaniach | Dane z Części 5; do tego czasu można prototypować na modelu z literatury (Technion) |
| **F2** | **Chwyty między flyerami (FS i VFS)** | Bez nich nie ma pełnych figur FS i VFS | 8–15 | Dziś bez projektu; osobna dyskusja projektowa (plan.md, Część 1 pkt 2) |

---

## 6. Pełny skok i strona (właściciel 2026-12-26)

| ID | Pomysł | Po co | Szacunek | Warunek / ryzyko |
|---|---|---|---|---|
| **K1** | **Paralaksa ze skydiverem na made4.pl**: przewijasz stronę, a skydiver spada przez warstwy chmur nad prawdziwym terenem | Pierwsze wrażenie i pokazanie, że tunel i skok to to samo latanie | 2–3 | Mamy Skydivera, niebo i ruch. Trzy filmy w hero zostają, chyba że właściciel zdecyduje inaczej. Najpierw 3–5 wzorców od niego, potem makieta |
| **K2** | **Samolot i wyskok w Lab**: drzwi, wyjście, przejście w swobodne spadanie | Brakujący początek skoku; materiał do przygotowania AFF | 2–3 | Modelu samolotu nie mamy (research 2.3: własny model bez nazw i malowań producentów). Swobodne spadanie jest gotowe |
| **K3** | **Otwarcie czaszy, lot i lądowanie jako animacja** (oglądana, nie sterowana) | Domyka skok; ten sam materiał zasila K1 | 3–5 | Czasza proceduralna (research 2.3). Treść o procedurach zatwierdza instruktor |
| **K4** | **Gra: latanie w tunelu i na czaszy** | Zasięg i zabawa; rozwinięcie wariantu C z `spolecznosc-i-gra.md` | 15–25 tunel; czasza osobno, bez wyceny | Model lotu nie istnieje. Punkt odniesienia niżej: Skyline |
| **K5** | **Misja na stronie**: edukacja i promowanie skydivingu | Mówi, po co jest Made4 i darmowe Lab; pomaga w rozmowie z partnerem | < 1 | Treść od właściciela |

**Skyline Canopy Flight** (https://skylinepara.com, przejrzane 2026-12-26 bez logowania: strona, instrukcja,
regulamin, zwiastun). Darmowa gra w przeglądarce i na Windows: wyjście z samolotu z 10 500 stóp, swobodne
spadanie, otwarcie, lot na czaszy, lądowanie, powtórka, tryb dla ucznia, gra z innymi. Ma też tunel. Dwie czasze
i jedna strefa zrzutu za darmo, reszta płatna (czasza 5–6,90 USD, 16 stref w pakiecie). Sponsorzy: Cookie,
OnlySwoopers, Pull Time.

- *Sterowanie czaszą, warte przejęcia jako wzór:* lewy i prawy uchwyt, oba naraz = wyhamowanie, przednie i tylne
  taśmy osobno na każdą stronę, balans w uprzęży, wystawienie nóg, odcięcie i zapas.
- *Regulamin (pkt 5)* zabrania inżynierii wstecznej. Można grać, oglądać i opisać zachowanie; nie wolno rozbierać ich
  kodu ani brać modeli. Fizykę czaszy piszemy od zera, z literatury.
- *Sama zaznacza*, że to rozrywka z przybliżoną fizyką, nie nauka. Nasza przewaga jest właśnie tam: polski język
  i pozycje dopracowane przez instruktora. Nie ścigać się z nimi na strefy zrzutu i czasze.

**Kolejność, jeśli ruszamy:** K5 → K1 (samo spadanie) → K2 → K3 → dołożenie samolotu i czaszy do K1. K4 po trenerze rund.

---

## 7. Odrzucone — nie wracać bez nowych powodów

| Pomysł | Dlaczego | Źródło |
|---|---|---|
| Proceduralne niebo (rysowane w kodzie) | Odrzucone przez właściciela 2026-10-07; realizm = prawdziwe dane i fizyczne światło | plan.md, Część 1 pkt 3 |
| Wysoka warstwa drobnych chmur | Wyrzucona po obejrzeniu w ruchu; przycisk „Chmury” przełącza zachmurzenie | handoff 2026-10-11 |

---

## 8. Czego nie sprawdziłem

Stanu utrzymania AR.js i MindAR; czy natywne śledzenie obrazów w WebXR na Chrome nadal wymaga flagi;
filtrów AR platform social (Instagram, TikTok); żadnego z pomysłów z sekcji 2 nie testowałem w prawdziwej
komorze. Rozgrywki w Skyline (wymaga konta) i WebXR na dzisiejszym
iPhonie (wpis z sekcji 2 opiera się na przewodnikach, nie na próbie).
