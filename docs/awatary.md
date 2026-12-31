# Awatary — brief, stan, decyzje, referencje

Jeden dokument o postaciach flyerów: czego chce właściciel, co jest w aplikacji, jak doszliśmy do obecnej
wersji, co zostało otwarte i na jakich referencjach się opieramy. Stan na 2026-10-09 (`main`, PR #20);
Czarny i Czerwony: nowe pliki z 2026-11-10 (sekcja 2 i tabela w sekcji 4).
Zastępuje `docs/awatary-brief.md` i `docs/awatary/tunnel-suit-reference-pack.md` z nieistniejących już
gałęzi `claude/schowaj-niebo` / `claude/awatary-r2` (pełna historia: `git fetch origin pull/19/head`).

Powiązane: potok techniczny `tools/avatars/README.md`, research opcji `docs/research-sceneria-awatary.md`
(sekcje 1 i 3), szczegóły sesji `docs/handoff.md`.

## 1. Czego chce właściciel

**Cel:** „naprawdę fajne, realistyczne awatary, które będą wyglądały jak ci skydiverzy”. Realizm mierzony
obrazem obok referencji, nie skryptem ani testami.

1. **Trzy rodzaje postaci:**
   - **tunelowy (indoor)** — obcisły kombinezon tunelowy, kask full face z ciemną szybą, rękawice, niskie buty,
   - **skydiver** — luźniejszy kombinezon z rigiem na plecach (kontener + uprząż),
   - **fun** — luźniejsza stylistyka („w stylu Fortnite, styl, nie kopie”) — jeszcze nie zrobiony.
2. **Kości:** szkielet Mixamo, którego używa silnik, zostaje bez zmian. Ulepszenia (łokcie, nadgarstki,
   głowa, plecy, bardziej anatomiczne zginanie) mile widziane, jeśli nie łamią kontraktu (sekcja 5).
3. **Kask zamiast twarzy;** Cookie G35, a od 2026-12-31 u Czarnego i Czerwonego do wyboru także kask w typie Sky; manekin bez kasku.
4. **Bez cudzego IP w publikowanych materiałach:** bez logo producentów na kombinezonach, twarze neutralne,
   nie podobizny zawodników. Logo na kombinezonie ma być wymienne w aplikacji (Made4 domyślnie, sponsor później).
5. **Kluczowa funkcja:** podmiana awatara na nagranym Torze.
6. **Później, w tej samej linii prac:** fizyka (turbulencja na wietrze, bezwładność ciała w strumieniu z dołu),
   wejście do tunelu (domyślny Tor od drzwi do komory, dopiero potem Figura/Sekwencja), gesty (machanie do
   widza, „coś zabawnego”), łopotanie luźnego kombinezonu.
7. **Zasady pracy:** właściciel nie robi Blendera. Nowy element najpierw jako 2–3 warianty na jednej stronie →
   akceptacja → dopiero aplikacja. Gdy metoda nie da oczekiwanego realizmu, powiedzieć to wprost przed robotą
   i zaproponować narzędzie albo zakup.

## 2. Co jest w aplikacji

Sześć postaci z Tripo, wybór per flyer w zakładce **Szyk** („Awatar · P#n”), zapis w localStorage
`tunnel.avatars`. Bez zapisu skład domyślny: Czarny / Czerwony na zmianę. Rejestr: `src/scene/avatars.js`.

| Klucz | Etykieta | Postać | Kask |
| --- | --- | --- | --- |
| `tunnel-black` | Czarny | tunelowy, czarny kombinezon, jasnoszare sneakersy, czerwony panel na boku (2026-12-31) | G35, 22,5 cm |
| `tunnel-red` | Czerwony | tunelowy, czerwony kombinezon, jasnoszare sneakersy, ciemny panel na boku (2026-12-31) | G35, 22,5 cm |
| `tunnel-f` | Tunelowa | kobieta, gładki kombinezon tunelowy | G35 |
| `skydiver` | Skydiver | kombinezon + uprząż + kontener | G35 z kamerą, 22,5 cm (od 2026-11-13) |
| `mannequin` | Manekin | X Bot z Mixamo (`xbot.glb`, od 2026-10-27, biały od 2026-12-30; wcześniej stylizowana bryła z Tripo) | bez kasku |

- **Kask Cookie G35** u wszystkich poza manekinem: matowa czarna skorupa, przydymiona lustrzana szybka od
  brwi do szczęki (szczęka matowa), bez napisów; u skydiverów kamera-bryła jak GoPro na szczycie. Odbicia na
  szybce i kasku z RoomEnvironment w `Flyer.jsx` (siła per materiał: `ENV`).
- **Czarny i Czerwony od 2026-11-10** to remaster z surowych modeli Tripo (2 mln trójkątów, tekstury 4096), a nie
  nowa generacja: detal (fałdy, szwy, sznurówki, palce) wypalony w mapę normalnych 2048, kask z osobną gładką
  szybką, szyja i ściągacz kołnierza jako czyste bryły, białe niskie sneakersy u obu (buty Czerwonego; u Czarnego
  przeszczepione, nogawki dociągnięte do buta), poprawiona sylwetka (nogi nad kostkami, płytsza talia, miednica i
  klatka, łokieć Czarnego 3 cm dalej od barku). 48 tys. trójkątów, 3,4 MB. `SEG.upperArm`/`forearm` strojone pod
  tych dwóch; Tunelowa, Skydiver i Manekin mają stare pliki i łokieć 2–5 cm obok uchwytu.
  Od 2026-11-13 kołnierz leży na krawędzi, wzdłuż której ucięto kombinezon, i rusza się z barkami (wcześniej przy
  połączeniu szyi z barkami była szczelina), a szyja nie łamie się w kreskę przy odchylonej głowie.
- **Czarny, Czerwony i Manekin od 2026-12-30** (`tools/avatars/retouch.py`, `mannequin.py`; same pliki GLB, bez generatora):
  kask pochylony o 8° i 1 cm niżej (broda bliżej piersi; pozycje bez zmian, więc w neutral belly wzrok idzie o 8° niżej),
  kości barku, łokcia i nadgarstka na środku rękawa (były 3–8 cm obok, przez co bark odjeżdżał przy skręcie), szyja węższa,
  w kolorze skóry (ciemny golf cofnięty 31.12), rękawice jasne z wierzchu i ciemne od spodu, ciemne podeszwy,
  chropowatość z tekstury. Manekin: białe ciało, szare stawy; ciemny pasek na oczach usunięty 2026-12-31.
- **Czarny i Czerwony od 2026-12-31** (ten sam `retouch.py`): kombinezony znów w kolorach sprzed 30.12, z szerokim panelem
  na boku (cienka linia i szary odcień cofnięte), bez odbić i połysku włókien. Tył kasku wystaje za kark o 4,5 cm (było
  0,7): kask 1,3 cm do tyłu, szyja pochylona do przodu. Wzorzec ze zdjęć z profilu: Cookie G35 na głowie i instruktorzy w
  tunelu, ok. 15–20% długości skorupy (oszacowane ze zdjęć, nie zmierzone).
- **Drugi kask od 2026-12-31** (`public/models/helmet-sky.glb`, `tools/avatars/helmet_sky.py`): bryła w typie Sky Helmets
  Fujin, bez logo, zbudowana z liczb, bez generatora. Domyślny jest Cookie z pliku awatara (właściciel
  cofnął Sky 31.12, po obejrzeniu na stronie); Sky włącza **Szyk → Kask** (jeden wybór dla wszystkich, `tunnel.helmet` w przeglądarce). `Flyer.jsx`
  zakłada kask na kość głowy w miejscu Cookie. Skydiver (kamera) i Tunelowa zostają przy Cookie.
- **Światło w Tunelu od 2026-12-30:** słaby obrys od tyłu na co dzień (`RIM` w `rimLight.js`, pełny tylko w filmie),
  cienie flyera na nim samym, mapa cieni 2048. Dotyczy wszystkich awatarów; Niebo bez zmian.
- **Skydiver od 2026-11-13** ma ten sam kask co Czarny i Czerwony (gładka szybka, 22,5 cm zamiast 24) z kamerą;
  ciało bez zmian (`tools/avatars/helmet_refit.py`).
- Kombinezony matowe, ~40 tys. trójkątów i 2–3 MB na model, rig `mixamorig:*`, każdy plik przechodzi
  `node scripts/glb-rig-check.mjs` (25/25, poza zerowa 0,0°).
- Kobiety są normalizowane do tego samego wzrostu co mężczyźni (`FLYER_HEIGHT` 1,8 m).
- **Wszyscy na jednej wysokości:** `Flyer.jsx` stawia podeszwę modelu tam, gdzie podeszwa rigu (modele mają
  różne nogi: −3,5…+1,7 cm). Przy przełączaniu awatara do wczytania stoi poprzedni model, w Szyku „Wczytuję
  model…”; przy pierwszym otwarciu strony scenę zakrywa ekran wczytywania, aż dojdą modele.
- `public/models/xbot.glb` (Adobe) od 2026-10-27 znów jest Manekinem w aplikacji (licencja: README, „Licencja”).

Zrzuty z aplikacji po ostatnich poprawkach kasku (poza repo):
`~/workspace/priv/awatary-src/2026-10-09-tripo-fpo/zrzuty-aplikacji/` — skład A Czarny/Czerwony/Skydiverka/
Manekin, skład B Tunelowa/Skydiver/Czarny/Czerwony; przód, Swobodna, zbliżenia głów, Światło 50 % i 200 %.

## 3. Jak powstaje postać

Pełna instrukcja z poleceniami: `tools/avatars/README.md`. W skrócie:

1. Zdjęcie z zawodów (Flyspot XI Polish Open) → `tripo generate image-to-image` → postać w T-pozie (15 kr.);
   poprawki wyglądu i widok z tyłu (oraz profil przy kamerze/kontenerze) tak samo.
2. `tripo make` z 2–3 widoków → model 3D (60 kr.).
3. `tripo anim rig --spec mixamo -p model=v1.0-20240301` (25 kr.; domyślny rig-v2.0 daje kości `tripo::*`).
4. `tools/avatars/tripo_to_app.py` → plik dla silnika (obrót, końcówki, decymacja, mat).
5. `tools/avatars/helmet_swap.py` → kask G35 (dawca: sam kask z Tripo, `g35-tripo-hd.glb` w archiwum),
   `--cam` dla skydiverów. Sylwetkę bez nowej generacji poprawia `tools/avatars/slim.py`.
6. Wpis w `src/scene/avatars.js`; `SEG` w `src/scene/segments.js` strojony pod domyślnego flyera.

**Koszt i kredyty:** 2000 kr. API Tripo (20 USD) kupione 2026-10-09, **zostało 20 kr.** — nowa postać
(~130 kr.) wymaga dokupienia. Kredyty API to osobny produkt niż subskrypcja Tripo Studio.

**Archiwum (poza repo):** `~/workspace/priv/awatary-src/2026-10-09-tripo-fpo/` — zdjęcia, obrazy T-pozy,
modele z Tripo, rigi, `przed-kaskiem/` (wejścia do `helmet_swap.py` — pliki z `public/models/` mają już kask
i nie nadają się na wejście drugi raz), `kask-g35/`, `aplikacja/` (= `public/models/`), `skrypty/`,
`zrzuty-aplikacji/`.

## 4. Decyzje i odrzucone drogi

| Kiedy | Co | Wynik |
| --- | --- | --- |
| 10-02 | Research źródeł (Mixamo, MPFB2, Meshy, Tripo, sklepy) | `docs/research-sceneria-awatary.md` |
| 10-08 | Meshy | odpada: API dopiero od planu Pro (20 USD/mies.) |
| 10-08 | TurboSquid (5 modeli skydiverów) | nie kupować: żaden rig nie jest `mixamorig`, 4–20× za ciężkie, licencja standardowa (II.7.b) zabrania publikacji modelu w otwartym formacie |
| 10-08/09 | Runda 1–2: własna postać skryptem (MPFB2 + kask, taśmy, strefy kolorów) | **odrzucona**: kask za mały, czarna twarz zamiast skóry, strefy wzmocnień czytają się jak dziury, buty jak platformy, skydiver „zabawka”. Wniosek: kodem nie da się zbudować fotorealizmu, potrzebny generator ze zdjęć |
| 10-09 | TRELLIS.2 (darmowy HF Space) | odpada: 2 min GPU dziennie bez konta, model to 120 s |
| 10-09 | Runda 3: Tripo ze zdjęć FPO | **przyjęta** („wygląda naprawdę nieźle”); bez logo Flyspot, kamera na kasku jak GoPro |
| 10-09 | Kask SkyHelmets Fujin (karbon / biały przy czerwonym) | zastąpiony: „wszędzie taki sam” → Cookie G35 |
| 10-09 | Manekin anatomiczny | zastąpiony stylizowanym (gładki, szwy przy stawach, jajowata głowa, bez kasku) |
| 10-09 | Skydiverka v1 (chłopięca sylwetka) | v2 z wprost nazwaną kobiecą figurą + `slim.py` |
| 10-09 | Dół szybki biały (odbicie studia) | szybka tylko od brwi do szczęki, ciemniejsze lustro |
| 10-27 | Szyja za wąska u Czarnego i Czerwonego; wzorzec osadzenia kasku = Skydiver | `tools/avatars/neck.mjs`: grubsze szyje (Czarny, Czerwony, Tunelowa), kask Czarnego niżej |
| 10-27 | Skydiverka, stylizowany manekin z Tripo | usunięte („nieatrakcyjne”); Manekin = znów X Bot z Mixamo (`xbot.glb`) |
| 11-10 | Higgsfield MCP zamiast Tripo | odpada na dziś: 0 kredytów, okres próbny wygasł 10-18; najtańszy plan 49 USD/mies. |
| 11-10 | Czarny i Czerwony „lepsi, dokładniejsze ciało i kask”, bez kredytów | remaster z surowych plików z 10-09: wypalony detal, kask z gładką szybką, korekty sylwetki według pomiarów |
| 11-10 | Uwagi właściciela do remasteru: proporcje, „ładne białe buty”, szyja „jak u normalnego człowieka” | szyja i kołnierz jako nowe bryły (stara szyja kończyła się strzępami pod kaskiem), białe sneakersy u obu, łokieć Czarnego, klatka −9 %, kask 22,5 cm zamiast 24; **przyjęte („pasuje”)** |
| 11-13 | „Przerwa na połączeniu szyi z barkami”; kask Skydivera jak u remasteru | kołnierz na krawędzi cięcia z wagami barków, wagi głowy od stawu w górę (bez kreski na szyi); Skydiver: sam nowy kask z kamerą (pełny remaster robił z kołnierza kurtki poduszkę); **przyjęte** |
| 12-30 | „Broda niżej” oraz raport o wyglądzie; dwóch krytyków (trener, grafik postaci) | kask 8° do przodu, kości rąk, materiały, linia na boku, biały manekin; zostają: karby kołnierza, mankiety |
| 12-31 | „Dlaczego avatar ma czarną szyję”; lepszy był szeroki czerwony pasek na boku, kolor wyblakły; kask z tyłu nie równo z szyją | szyja w kolorze skóry, kombinezony w dawnych kolorach, tył kasku 4,5 cm za karkiem; z 30.12 zostają: broda niżej, kości rąk, rękawice, buty, manekin |
| 12-31 | „Zrób drugi kask, ale Cookie nie wyrzucaj”; „usuń czarny pasek z oczu” Manekina | drugi kask i przełącznik w Szyku; Manekin bez paska |

Wzorce wyglądu z płatnych modeli (TurboSquid, w tym Skydiver Female) służą tylko jako opis słowami — obraz
nigdy nie idzie do generatora.

## 5. Kości — kontrakt i możliwe ulepszenia

Decyzja o szkielecie (Mixamo jako format pliku, nasz rig kanoniczny), mapa nazw Mixamo/VRM/SMPL i zakresy
ruchu stawów względem anatomii: `docs/szkielet-i-zakresy.md` (2026-10-25).

- **Kontrakt `retarget.js` (nie zmieniać):** 20 stawów + 5 końcówek w nazwach `mixamorig:*`, bez kości
  pośrednich między stawami, +Y góra, twarz +Z, rodzic `Hips` bez obrotu. Każdy nowy model przechodzi
  `node scripts/glb-rig-check.mjs plik.glb`.
- **Ulepszenia bez zmiany kontraktu** (kości-dzieci poza łańcuchem stawów są dozwolone): kości twist
  przedramienia, ramienia i uda (skręt nadgarstka i kolana bez zgniatania siatki), palce, kość szczęki/wizjera;
  wagi i korekcyjne shape keys (łokieć, kolano, bark).
- **Ulepszenia wymagające zmian w silniku** (osobny spec): presety dłoni (otwarta, pięść, machanie), skręt
  nadgarstka i głowy jako osobne suwaki, więcej segmentów kręgosłupa (dziś 3 + szyja), bardziej anatomiczne
  limity w `joints.js`.

## 6. Otwarte

Kolejność nieustalona — do decyzji właściciela.

0. **Po wersji z 2026-11-10:** skrypty remasteru: `tools/avatars/README.md`, sekcja „Remaster z surowych
   modeli” (surowe pliki i gotowy kask poza repo: `~/workspace/priv/awatary-src/`); film
   Czarnego na made4.pl jest wyrenderowany z nową postacią razem z podmianą plików (ta sama scenka i pętla);
   Skydiver ma od 11-13 tylko nowy kask; szyja jest gładka, bez ścięgien; zupełnie nowe
   ciało wymaga kredytów generatora.
1. **Szlify na szkicu (gałąź `claude/awatary-szlify`, nie do merge):** gładka szybka G35, Skydiverka z kontenerem
   Skydivera, manekin robot — właściciel nie przyjął całości; strona https://claude.ai/artifact/H2tiKim7Wfekk5o6VULGMP.
2. **Gładka szybka:** krawędź szybki jest ząbkowana (wybór po ścianach siatki); szybka jako osobna, gładka
   bryła (podpowiedź właściciela). Bez kredytów Tripo.
3. **Łopotanie kombinezonu:** shader falowania z maską luźnego materiału (skydiver).
4. **Wzrost kobiet:** dziś 1,8 m jak mężczyźni; niższy wymaga zmian w pozach i `SEG`.
5. **Kolor i logo per flyer:** przy wypalonej teksturze to maska/tint albo osobna generacja na kolor;
   wymienne logo (Made4, sponsor).
6. **Wybór awatara zapisany w Torze** (dziś tylko localStorage przeglądarki) — schemat, migracja, player
   publiczny; stare Tory → domyślny awatar.
7. **Twarze:** neutralne przed publikacją (dziś zakryte kaskiem).
8. **Postać „fun”**, fizyka v2, wejście do tunelu, gesty (sekcja 1, pkt 6).

## 7. Referencje wyglądu

Pakiet „Tunnel Suit Reference Pack” od właściciela (2026-10-08, https://claude.ai/artifact/Kx61vqAKEDZ2tkjXBhXHSv)
w skrócie. Obrazy: `docs/awatary/ref-a-skydiver-3-4.jpg` (przód 3/4, A-pose), `docs/awatary/ref-b-skydiver-canopy.jpg`
(przód + czasza). To renderingi z biblioteki modeli, nie produkty M87 (przypisanie niepotwierdzone), i pokazują
zestaw **do skoku** — w tunelu lata się bez uprzęży, kontenera i czaszy, więc to osobne, wyłączane elementy.

**Co widać na obrazach:**

| Element | Opis |
| --- | --- |
| Kask | biały błyszczący full face, ciemna szyba na cały przód, wyraźna szczęka |
| Kombinezon | jednoczęściowy, dopasowany, lekko matowy; zamek centralny od szyi do krocza, stójka |
| Wzmocnienia | czarne panele nad łokciami i na kolanach, mankiety przy nadgarstkach |
| Lamówka | pomarańczowa wzdłuż bocznego szwu tułowia i zewnętrznej strony nogi |
| Rękawice / buty | białe z perforacją / czarne niskie trailowe, gruba podeszwa |
| Tylko skok | niebieska wyściełana uprząż z D-ringiem, czarny kontener, czasza ram-air |

**Producenci (dane ze stron, 2026-10):**

- **M87 Flywear** (Warszawa, na miarę): Orion (od 690 €, ciasny, 96 % poliester / 4 % elastan, Poly Stretch),
  Nexon (od 620 €, płaskie szwy, 280 g/m²), X-Jet (luźniejszy), X-Core (dla początkujących), Cygnus (skokowy);
  wzmocnienia łokci i kolan z Cordury; każdy panel w osobnym kolorze. 32 pomiary ciała, tolerancja do 2 mm.
  m87.pl/products/tunnel-suits, m87.pl/technology, m87.pl/how-to-measure.
- **Tonfly** (Słowacja/Włochy): kombinezony Sky-Tunnel (Classic, Race, Flex, Vfs, Heavy duty); kaski TFX full
  face (~960 g, norma XP S 72-600) i ICE open face. 28/29 pomiarów (M/K). tonfly.com/suits.php.
- **Rainbow Design Flow** (Siplex + spandex, neopren na łokciach i kolanach, zamki odporne na siatkę) i
  **Intrudair Tunnel Freestyle** (Cordura na łokciach i kolanach) — przez wingstore.aero.
- **Bonehead Fusion** (karbon, wizjer poliwęglanowy 2 mm). Boogeyman i Sky Helmet blokują roboty — brak danych.

**Uwagi do sceny** (wiedza ogólna, do potwierdzenia przez instruktora): kombinezon tunelowy jest bliżej ciała
niż skokowy; wzmocnienia chronią przed otarciami o siatkę; typowe pozycje do pokazania: belly, back, sit fly,
head down; tkanina w strumieniu wibruje i faluje — przy luźnych krojach przyda się symulacja materiału.
