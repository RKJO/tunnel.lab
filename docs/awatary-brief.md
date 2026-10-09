# Awatary — brief właściciela (2026-10-08 wieczór) i plan

Zapis rozmowy z właścicielem (mowa → tekst, uporządkowane) plus moje domyślne rozstrzygnięcia.
Research opcji i kontrakt silnika: `docs/research-sceneria-awatary.md` (sekcja 1 i 3).
Wzorzec wyglądu: strona właściciela „Tunnel Suit Reference Pack”
(https://claude.ai/artifact/Kx61vqAKEDZ2tkjXBhXHSv) — tekst i dwa obrazy skopiowane do `docs/awatary/`.

## Czego chce właściciel

1. **Wizualizacje najpierw.** „Zrób mi jakieś wizualizacje, jak byś sobie wyobrażał, że mniej więcej będą
   wyglądały te awatary” — do wyboru stylu (rozważa czarne kombinezony). Trzy postacie:
   - **tunelowy (indoor)** — obcisły kombinezon tunelowy jak w pakiecie referencyjnym (M87 Orion/Nexon:
     korpus Poly Stretch, czarne wzmocnienia łokci i kolan z Cordury, lamówka w kolorze akcentu, zamek
     centralny, stójka, rękawice, niskie buty; kask full face z ciemną szybą),
   - **skydiver** — „trochę luźniejszy kombinezon z rigiem na plecach, w sensie ze spadochronem”
     (kontener + uprząż jako osobne, wyłączane elementy),
   - **fun** — luźniejsza stylistyka (wcześniej: „w stylu Fortnite, styl, nie kopie”).
2. **Kości.** „Najważniejsze, żeby kości, których już używamy z Mixamo, zostały bez zmian — albo jeżeli
   możesz coś ulepszyć, napisz: więcej kontroli nad łokciami, nadgarstkami, głową, plecami, wyginaniem
   ciała bardziej anatomicznie. Masz pole do popisu, żeby zbudować nowy model; podejrzyj obecny Mixamo.
   Jeżeli możesz to zrobić lepiej, nie szczędź czasu.”
3. **„Naprawdę fajne, realistyczne awatary, które będą wyglądały jak ci skydiverzy.”**
4. **Fizyka (później, w tej samej linii prac):** lepsza turbulencja na wietrze i bezwładność ciała w tunelu,
   gdzie wieje z dołu.
5. **Wejście do tunelu (później):** domyślny Tor/Figura wprowadzająca flyera do komory (od drzwi), dopiero
   potem zaczyna się właściwa Figura/Sekwencja — zamiast startu z jednego punktu.
6. **Gesty (później):** np. machanie do widza, „coś zabawnego”.
7. Wcześniejsze notatki (2026-10-07): właściciel nie robi Blendera; kask + gogle zamiast twarzy; jedno ciało
   w formacjach, różne kolory; logo na kombinezonie wymienne w aplikacji (Made4 domyślnie, sponsor później);
   kluczowa funkcja = podmiana awatara na nagranym Torze; kierunek: generator AI (Meshy/Tripo) z próbą na
   darmowych planach — **ale** (research 2026-10-08) Meshy ma API dopiero od Pro (20 USD/mies.), Tripo
   płatne za model; klucza nie ma. Decyzje 2026-10-08 ~19:00: Niebo schowane, klucza Google nie ma, najpierw
   awatary „porządnie, docelowo”, potem niebo „na pełnych obrotach”.

## Moje domyślne rozstrzygnięcia (zadane właścicielowi ~19:25, czekają na „ok” albo poprawkę)

1. Styl realistyczny = pakiet referencyjny; per flyer zmienne: kolor bazy, kolor akcentu, kolor kasku, logo.
2. „Fun” = te same proporcje ciała, inny strój/kask (jedno `SEG`); inne proporcje (Fortnite) = rig per postać,
   kilka dni więcej — tylko jeśli właściciel tego chce.
3. Źródło ciała TERAZ: MPFB2 (MakeHuman w Blenderze, wynik CC0, bez konta i kosztów), proporcje strojone pod
   `SEG`; to zastąpi też `xbot.glb` (Adobe). AI dopiero po kluczu.
4. Kask modelowany w Blenderze razem z ciałem; kolor z aplikacji.
5. Wybór awatara zapisany w Torze per flyer (widz playera widzi), stare Tory → domyślny awatar.
6. Bez pytania: podobizna instruktora — nie; jedno ciało w formacjach.

## Kości — co zostaje, co można ulepszyć (do decyzji po wizualizacjach)

- **Zostaje kontrakt** `retarget.js`: 20 stawów + 5 końcówek w nazwach `mixamorig:*`, bez kości pośrednich
  między stawami, +Y góra, twarz +Z, rodzic `Hips` bez obrotu. Każdy nowy model przechodzi
  `node scripts/glb-rig-check.mjs plik.glb`.
- **Ulepszenia bez zmiany kontraktu** (kości-dzieci poza łańcuchem stawów są dozwolone): kości twist
  przedramienia/ramienia i uda (lepsze skręcanie nadgarstka i kolana bez „zgniatania” siatki), palce (Mixamo
  standard ma je; dziś końcówka `HandMiddle1`), kość szczęki/wizjera kasku. Wagi i korekcyjne shape keys
  (łokieć, kolano, bark) poprawiają anatomię bez zmian w silniku.
- **Ulepszenia wymagające zmian w silniku** (osobny spec): sterowanie palcami/dłonią (presety: otwarta,
  pięść, machanie), skręt (roll) nadgarstka i głowy jako osobne suwaki, krzywa kręgosłupa z większą liczbą
  segmentów (dziś 3 + szyja), bardziej anatomiczne limity stawów w `joints.js`.

## Plan (kolejność, każdy punkt kończy się obrazem do oceny — pamięć `feedback-show-each-step`)

1. **Wizualizacje** (Blender, Cycles, studio jak w referencji): trzy postacie × ujęcia przód 3/4 · bok · tył
   + jedna poza belly; dwie palety (biała jak referencja i czarna); strona z wariantami → wybór właściciela.
2. Ciało MPFB2 → rig w nazewnictwie Mixamo → `glb-rig-check` → `SEG` → meshopt ≤ 1,5 MB → podmiana w
   przeglądarce, zrzuty w komorze (narzędzie `e2e/shots.spec.js`).
3. Kombinezon tunelowy + kask + buty jako siatka (jeden materiał, tekstura ≤ 1024², strefy kolorów przez
   maskę: baza / akcent / wzmocnienia / kask / logo) → kolory per flyer w aplikacji.
4. Skydiver (luźniejszy kombinezon, kontener, uprząż — osobne obiekty) i „fun”.
5. Wybór awatara w Torze per flyer (schemat, migracja, UI, player publiczny).
6. Fizyka: turbulencja/bezwładność v2 · wejście do tunelu jako domyślny Tor · gesty.

## Decyzje właściciela po rundzie 1 (noc 8/9 X 2026, mowa → tekst)

- „Kształt w miarę okej”; kask „nieestetyczny, zrobić lepiej”; skydiver i uprząż też lepiej (rozumie, że to makiety).
- **Wzorzec: tunelowy czarny.** Kolor kombinezonu zmienny, bo w tunelu będą cztery postacie — każda w innym kolorze.
- Co najmniej **cztery modele**: tunel i skydiver, mężczyzna i kobieta („żeby też była female”).
- Pytanie o Tripo (studio.tripo3d.ai) i inne narzędzia: „nie musimy kupować”; modele ze stocka były punktem odniesienia,
  „jeżeli dasz sobie radę sam, to rób od razu”. Odpowiedź i wynik: runda 2 zrobiona własną ścieżką (CC0), Tripo
  niepotrzebne; ewentualnie do rekwizytu (kask/kontener ze zdjęcia marki).
- Moje domyślne rozstrzygnięcia (bez odpowiedzi właściciela): cztery modele = M/K × tunel/skydiver, „fun” piąty później;
  kolory = baza + lamówka z czterech presetów za kolorami torów (P#1 czerń + czerwień Made4), kask czarny; wybór modelu
  per flyer na razie bez UI (`src/scene/avatars.js`, `localStorage` `tunnel.avatars`), selektor w Torze następny.
- Wynik rundy 2: https://claude.ai/artifact/3KMieCudaZbnjaf2jVXj6E (kask ×3, wzorzec M/K, skydiver v2, cztery modele w aplikacji).
