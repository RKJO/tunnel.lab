# Strona www Made4 — ustalenia (etap 6)

Stan na 2026-10-14. Rozmowa projektowa w toku, spec jeszcze nie napisany. Kolejna sesja zaczyna od
sekcji hero (patrz niżej), potem oferta.

## Podział na kawałki (każdy z osobnym specem i planem)

1. **Migracja studia na `app.made4.pl`** — technika, przed pierwszymi publicznymi linkami (plan.md, Część 2).
2. **Publiczny player** — tylko oglądanie, telefon, elementy oznaczone w adminie jako widoczne.
3. **Strona Made4** — główna, o mnie, oferta, formularz z WhatsAppem, analityka.
4. **Terminy z FlySpotu w formularzu** — najpierw próba wykonalności, gdy właściciel pokaże źródło danych.
5. **Później** — właściwa rezerwacja (osobna rozmowa), blog, „Dla tuneli”, wersja EN.

## Ustalone

- **Odbiorca nr 1:** przyszli kursanci z Instagrama i TikToka. Strona dla tuneli później.
- **Kontakt w pierwszej wersji:** formularz + WhatsApp. W formularzu można, ale nie trzeba, wybrać
  datę z wolnych terminów pobranych ze strony FlySpotu (tam właściciel uczy). To propozycja terminu,
  nie rezerwacja. Formularz działa także bez tych danych.
  - Ryzyka terminów: to sloty tunelu, nie dostępność instruktora; zmiana strony FlySpotu psuje pobieranie;
    trzeba sprawdzić, czy wolno używać tych danych.
- **Linki z social** (sprawdzone 14.10):
  - Instagram: link w opisie rolki nie jest klikalny (wyjątek: test dla części płatnych kont Meta Verified).
    Klikalne są link w bio, naklejka z linkiem w relacji i wiadomość prywatna.
  - TikTok: link w bio od 1000 obserwujących albo przy zweryfikowanym koncie firmowym (źródła się różnią —
    sprawdzić w aplikacji, czy jest pole „Witryna”).
  - Decyzja: w bio „Umów zajęcia” → strona główna i „Loty 3D” → publiczna lista lotów (najnowsze na górze).
    Relacje linkują wprost do lotu. Każdy lot w playerze ma przycisk „Umów zajęcia”. Bez osobnej strony `/ig`.
- **Treści piszemy razem:** do każdej sekcji otwarte pytania, właściciel odpowiada dłuższą wypowiedzią
  (dyktuje), z tego powstaje szkic do poprawy. Bez tekstów wymyślonych za właściciela.
- **Sekcje, których chce właściciel:**
  - hero — ma robić wrażenie,
  - oferta: zajęcia indywidualne, przygotowanie do kursów „FF” (do wyjaśnienia: AFF czy freefly),
  - zajęcia dla dzieci, z grafikami (pewnie generowanymi),
  - formularz kontaktowy,
  - o mnie: zdjęcia, pies Figa, biegi górskie, freediving, góry,
  - przy lotach w playerze krótkie opisy, np. czym jest latanie na brzuchu.

## Rekomendacje (do przyjęcia albo odrzucenia — to nie są decyzje)

- **Zgłoszenia:** jeden przycisk „Umów zajęcia” wszędzie (na telefonie przyklejony do dołu); WhatsApp
  z gotową wiadomością z nazwą lotu; krótki formularz z obietnicą czasu odpowiedzi; player jako wyróżnik;
  opinie kursantów i uprawnienia; FAQ; ceny „od…”.
- **Google:** wizytówka Google (Google Business Profile); osobna podstrona na każdą ofertę; strony
  renderowane na serwerze, nie tylko JS; obrazek podglądu dla każdego lotu (WhatsApp, Messenger);
  dane strukturalne (wizytówka, FAQ), mapa strony, szybkie ładowanie na telefonie.
- **Analityka:** narzędzie bez cookies (bez banera zgód), znaczniki UTM w linkach z social, źródło
  zapisane przy każdym zgłoszeniu. Piksele Mety i TikToka dopiero przy płatnych reklamach.
- **Prawo:** polityka prywatności (RODO), przy dzieciach zgoda opiekuna.
- **Mapa strony (propozycja):** główna (hero → metoda z podglądem lotu → kafelki oferty → opinie →
  krótko o mnie → FAQ → formularz) i podstrony: Loty, po jednej na ofertę, Dzieci, O mnie, Polityka prywatności.

## Hero — stan i start następnej sesji

- **Odrzucone 14.10:**
  - makiety A–D (film z Blendera, flyerzy w tunelu 3D, postać macha, prawdziwe nagranie):
    https://claude.ai/artifact/8qhEndeKxAgUJc7vyeeejT
  - propozycja v1 „Z tunelu do 3D” (nagranie w szybie → skan → analiza 3D z etykietami → tor z góry):
    https://claude.ai/artifact/EwqK1LnxbQLHNNMiLGSNgC
  - Właściciel: „nie podoba mi się”. Powód nie został omówiony — **zacząć od niego**.
- **Co mówił właściciel:** hero ma robić wrażenie; postać, której głowa idzie za myszką i która macha
  przy przewijaniu, to tylko pomysł; możliwe też flyerzy w tunelu albo film; przejrzeć najlepsze ostatnio
  hero robione z AI; narzędzia do rozważenia: Higgsfield, ElevenLabs (do potwierdzenia, że o to chodziło),
  Framer Motion albo nasze skille od animacji. Generowanie wideo przez AI — „nie wiem, czy aż tak bym chciał pójść”.
- **Proponowany start:** właściciel pokazuje 3–5 stron lub sekcji hero, które mu się podobają (link
  albo zrzut), i mówi, co w nich działa. Dopiero potem jedna propozycja.
- **Z researchu 14.10:**
  - Face Looker (Replicate, open source): z jednego zdjęcia twarzy siatka kierunków spojrzenia — efekt
    „głowa za kursorem”, lekki, działa też na telefonie.
  - Higgsfield: oficjalny MCP od 30.04.2026 (płatny plan) albo API płatne za użycie (od 5 $).
    Nieoficjalnych serwerów „unlimited” nie używać.
  - Wideo w hero: bez dźwięku, w pętli, mocna pierwsza klatka, spokojne miejsce na tekst, osobne kadry
    na telefon i komputer; film przewijany scrollem tnie się na słabszych Androidach.
  - Na stronach trenerów najlepiej działa twarz trenera na pierwszym ekranie.
- **Z researchu 14.10 wieczór (Higgsfield + motion z filmu, kursor i scroll):**
  - Higgsfield to przede wszystkim zdjęcie → klip 3–8 s; jedno konto, wiele modeli (Kling, Veo, Seedance,
    WAN, Sora). Ruch kamery z presetów (dolly, orbit, crane, push-in…) albo opisany w promptcie (WAN Camera
    Control). Workflow: wgraj zdjęcie → wybierz ruch/preset → opisz, co robi postać → model i długość → generuj;
    zmieniać jedną rzecz na próbę. Własny film wchodzi tylko do Recast / Edit Video (podmiana postaci przy
    zachowaniu ruchu) i Upscale — do potwierdzenia po zalogowaniu.
  - Higgsfield MCP (hostowany, OAuth w przeglądarce, bez klucza):
    `claude mcp add --transport http --scope user higgsfield https://mcp.higgsfield.ai/mcp`;
    narzędzia generate_image / generate_video / create_character / get_generation_status. Wg blogów ~150
    darmowych kredytów/mies., klip 20–60 kredytów, Basic 9 $/mies. — oficjalny cennik to SPA, sprawdzić w aplikacji.
  - Film sterowany scrollem (styl Apple): (a) `<video>` + `currentTime` z postępu scrolla — płynne tylko po
    przekodowaniu z gęstymi klatkami kluczowymi (`ffmpeg … -g 10`; sprawdzić `ffprobe -skip_frame nokey`),
    720p wystarczy; (b) klatki JPG/WebP na `<canvas>` (60–180 klatek, GSAP ScrollTrigger scrub) — pewniejsze,
    więcej pamięci. Gotowy wzorzec pipeline'u: repo scroll-cinematic-claude (Higgsfield MCP → klip → ffmpeg →
    canvas + Lenis). Nasze skille: core-3d-animation:gsap-scrolltrigger.
  - Postać/obraz za kursorem: (a) nasz awatar Tripo w three.js — kość głowy `lookAt` kursora, zero nowych
    narzędzi; (b) Spline „Look At”/„Follow” (community: „Robot follow cursor”); (c) zdjęcie + mapa głębi
    (PIXI displacement / Framer „3D Image Depth Map”; głębię liczy np. Depth Studio w przeglądarce).
    Na telefonie kursora nie ma — potrzebny fallback (żyroskop albo pętla).
  - Do obejrzenia jako wzorce: Awwwards „Scroll-based Video Sequence” (Sol), 21st.dev „Hero Scrub”,
    Webflow „Video scrub on scroll”, Spline „Robot follow cursor”, CodePen depth-map parallax (fatik).
- **Decyzja 14.10 wieczór (brief właściciela):** hero = stylizowany film AI z Higgsfielda (instruktor
  + dziecko, 5 ujęć, scroll przewija klatki na `<canvas>`; bez myszki). Brief, prompty, granice metody
  i stan kodu (`site/hero/`, `tools/hero/`): `docs/hero-higgsfield.md`. Podgląd: `site/hero/index.html`.
- **15.10 — druga propozycja i uzgodnienie:** właściciel podesłał dokument „Hero z Motion (Framer Motion)
  + Claude Code” (https://claude.ai/artifact/Nj4Us98RgguSJbqR5eipzh). Uzgodnienie w
  `docs/hero-framer-motion.md`: komputer = film z Higgsfielda na klatkach, telefon i reduced-motion =
  warstwy ilustracji animowane biblioteką Motion (vanilla, bez Reacta); najpierw jeden klip testowy 8 s.
  Do decyzji właściciela: paleta (strony vs granat/cyjan z dokumentu).
- **Rekomendacja materiałowa:** zamiast AI krótkie nagranie w tunelu według listy ujęć (lot solo pionowo
  i poziomo, prowadzenie osoby, która zgodzi się na pokazanie, machanie i zaproszenie przy drzwiach).

## Materiały właściciela

`~/Pictures/Made4_web` (katalog „inne ” ma spację na końcu nazwy):
- `ja/` — portret z Figą na ramieniu (`figa/1000006256.JPEG`, najmocniejsze zdjęcie), selfie frontalne
  (`fotos/IMG_3261`, `fotos/IMG_5875`), zrzut z TVP Info („instruktor Flyspot”), biegi, freediving, góry, triathlon.
- `tunnel/` — zawody FPO XI (fotograf „PW”), ścianka FlySpot, odprawa dzieci (IMG_3281–3302), wnętrze tunelu
  (IMG_7465–7470), filmy: IMG_3276 (41 s, prowadzenie kursanta, pionowe 4K), IMG_3264–3272 (trening na ziemi),
  IMG_3294/3296 (dzieci), P1036006/10 (poczekalnia).
- `inne ` — zdjęcia kasków producentów, referencje modeli, tabela pozycji: tylko jako wzór, nie na stronę.

## Otwarte pytania

1. Oferta: jakie zajęcia; „FF” to AFF czy freefly; dla kogo; czas zajęć, kto kupuje minuty w FlySpocie, ceny; gdzie lata.
2. Zgody przed publikacją: wizerunek kursantów i dzieci, prawa fotografów (FPO XI, znaki wodne przy biegach),
   logo i wnętrze FlySpot na własnej stronie.
3. Czy w ogóle AI (konto, zgoda na wysłanie zdjęć). Kreskówkowa postać z Figą — pomysł, nie decyzja.
4. `docs/plan.md`, „Wydanie 1”, krok 3 jest nieaktualny (układ studia scalony) — poprawić na starcie etapu.

## Uwaga techniczna (artefakty z makietami)

Artefakty claude.ai nie serwują `.glb` (model trzeba podać jako JSON z base64), a ich CSP blokuje
`fetch(blob:)`, którym GLTFLoader czyta tekstury — trzeba wymusić TextureLoader. Makiety testować pod
emulowanym CSP, zanim powie się, że działają.

## Teksty — kolejność sekcji i pytania do właściciela (15.10 wieczór)

Zasada bez zmian: właściciel dyktuje odpowiedź na pytania sekcji, z tego powstaje szkic, nic nie wymyślamy
za niego. Kolejność = kolejność na stronie głównej. Teksty trafiają potem do `site/index.html`.
Spis innych stron z tunelami, o którym mówił właściciel, nie leży w repo — podeśle go sam; wpisać tutaj
jako „Wzorce” (3–5 stron + jedno zdanie, co w każdej działa) przed makietą całości.

| # | Sekcja | Co ma zrobić u czytelnika | Pytania do dyktowania |
|---|---|---|---|
| 1 | Hero | zatrzymać i powiedzieć w jednym zdaniu, co to jest | Jedno zdanie: co robisz i dla kogo. Napis przycisku: „Zarezerwuj lot” (dziś na prod) czy „Umów zajęcia” (decyzja z 14.10)? |
| 2 | Jak to działa (metoda + player) | pokazać, czym różnisz się od samego wykupienia minut | Jak wygląda zajęcie od kontaktu do końca (odprawa, lot, omówienie, nagranie)? Co uczeń dostaje w playerze 3D i po co mu to? |
| 3 | Oferta — 3 kafle | wybór właściwego kafla | Dla każdego: dla kogo, ile trwa, kto kupuje minuty w FlySpocie, gdzie (FlySpot Warszawa?), cena „od…” albo „napisz po wycenę”. Kafle: zajęcia indywidualne; przygotowanie do kursów „FF” — **AFF czy freefly?**; dzieci. |
| 4 | Dzieci | rodzic ma zdecydować | Od ilu lat, czego dziecko uczy się w 5–10 min, co rodzic musi wiedzieć przed (ubiór, strach, zgoda). |
| 5 | Opinie | zaufanie | Kogo można zacytować z imienia i czy mają zgodę; 3–5 zdań od kursantów albo rodziców. |
| 6 | O mnie (krótko, pełne na podstronie) | zaufać człowiekowi | Od kiedy latasz, od kiedy uczysz, 2–3 liczby (lata, godziny, kursanci); Figa, biegi górskie, freediving, góry — po jednym zdaniu, dlaczego to na stronie. |
| 7 | FAQ | zdjąć obawy przed napisaniem | 5 pytań, które słyszysz najczęściej od nowych osób, i Twoje odpowiedzi. |
| 8 | Formularz + WhatsApp | zgłoszenie | Jakie pola (imię, telefon, kto leci, kiedy); obietnica czasu odpowiedzi; treść gotowej wiadomości WhatsApp. |
| 9 | Stopka | formalności | Dane firmy do stopki i polityki prywatności; czy logo i nazwa FlySpot mogą być na stronie. |

Podstrony (teksty później, po głównej): Loty (publiczny player), po jednej na kafel oferty, Dzieci, O mnie,
Polityka prywatności.

## Decyzje właściciela 15.10 wieczór (pytania po kolei)

1. **Paleta:** zostaje paleta z produkcji (`site/index.html`: ciepła czerń `#0a0908`/`#191310`, czerwień `#ef3b24`,
   krem `#f3ece3`, szarość `#9c9490`). Granat/cyjan z dokumentu o hero odrzucone.
2. **Ceny:** domyślnie „napisz o cenę” (przycisk → WhatsApp/formularz). Wyjątek możliwy: cena zajęć
   indywidualnych (coachingu) może być pokazana, jeśli właściciel poda kwotę; bez kwoty zostaje „napisz o cenę”.
3. **Zgłoszenia:** kanał = WhatsApp. Formularz dostaje backend w Django na `app.made4.pl` (ten sam, który i tak
   będzie serwował publiczny player i zapisane Pozycje): zapis zgłoszenia w bazie (ze źródłem/UTM), potem
   przekierowanie do WhatsAppa z gotową wiadomością. Bez osobnej usługi formularzowej.
4. **Terminy z FlySpotu:** robimy w wersji 1 według researchu właściciela `docs/kiedy-lecimy-flyspot.md`
   (nieoficjalne API `be.flyspot.com`, tylko odczyt, dni + półgodzinne sloty, zweryfikowane 23.10.2026 = 18 slotów
   jak na stronie). Backend w Django na `app.made4.pl` (cache 3–5 min, timeout 5 s, przy błędzie sam formularz
   z „preferowany termin”). Zgłoszenie = WhatsApp z gotową treścią (decyzja 3), nie rezerwacja.
   Otwarte z tego specu: z której oferty FlySpot brać sloty (ID), czy pokazywać ceny FlySpot, czas odpowiedzi
   „w ciągu X godzin”, czy mail potwierdzający do klienta, czy lista zgłoszeń w adminie.
5. **Język:** wersja 1 tylko po polsku; angielski później (jak w planie).
6. **Publikacja:** cała nowa strona naraz (jeden PR podmienia `site/index.html`), nie sekcjami.
7. **Zgody:** wszystko w `~/Pictures/Made4_web` (kursanci, dzieci, FPO XI, TVP Info) jest do użycia; właściciel ma zgody. Zgody nie są w repo — tylko jego deklaracja z 15.10.
8. **FlySpot:** tylko jako miejsce (nazwa w tekście: „uczę we FlySpot Warszawa”), bez logo. Wnętrze tunelu na zdjęciach własnych OK (pkt 7); w obrazach z AI bez logo (zasada z `hero-higgsfield.md`).
9. **Grafiki z AI:** zostają na stronie obok prawdziwych zdjęć; właściciel bierze plan Higgsfield na miesiąc.
   Na razie w makiecie **miejsca na grafiki** (placeholdery z opisem, co ma być), generowanie później — najpierw
   wspólna decyzja o stylu (kreskówkowy czy realistyczny). Dotyczy tak samo hero (v4 Pixar vs v3 fotorealizm).
10. **Opinie:** na razie brak; właściciel doda później. W wersji 1 sekcja opinii nie wchodzi (nie publikujemy pustej ani wymyślonej) — dojdzie, gdy będą cytaty.
11. **Kontakt:** WhatsApp +48 531 356 412 (jak na produkcji) — OK. Instagram: `rafal__jozwiak`. TikTok: nie podany.
    E-mail do zgłoszeń: jeszcze nie ma; właściciel założy skrzynkę na domenie `made4.pl` (np. `info@` albo
    `kontakt@`) i poda później. Do tego czasu formularz = tylko WhatsApp.
12. **Stopka i Google:** w stopce sama nazwa (Made4); NIP niepotrzebny (właściciel nie jest pewien — w polityce
    prywatności i tak musi być administrator danych: nazwa + kontakt, NIP nie jest wymagany). Wizytówka Google
    istnieje (pod inną nazwą niż Made4 — do uporządkowania); klucz/API do niej właściciel poda później.
    **Konfiguracja:** jeden plik `.env` wspólny dla frontu i backendu, nie dwa.
13. **Uprawnienia i staż:** instruktor od 2019, uprawnienia IBA (International Bodyflight Association). **NIEAKTUALNE 22.10: właściciel nie ma IBA — patrz niżej.** Godziny, liczba kursantów, szczegóły certyfikatów — właściciel doda później.

### Terminy z FlySpotu — decyzje do `kiedy-lecimy-flyspot.md` (15.10 wieczór)

1. **Oferta źródłowa:** na start „Loty dla osoby dorosłej”, wariant „2 loty”, Warszawa (ID z researchu, w `.env`);
   właściciel podmieni ID później.
2. **Ceny:** żadnych cen przy slotach. Kliknięcie slotu tylko wpisuje go do zgłoszenia jako proponowany termin lotu (trafia do treści wiadomości WhatsApp).
3. **Czas odpowiedzi:** bez obietnicy godzin. Dopisek tylko: „To nie jest rezerwacja. Sprawdzę dostępność w tunelu i odezwę się, żeby potwierdzić termin.”
4. **Mail potwierdzający do klienta:** tak, zakładamy przy okazji skrzynkę na `made4.pl` (MyDevil, SMTP z backendu).
   Propozycja adresu: **`lecimy@made4.pl`** (pasuje do nagłówka sekcji „Kiedy lecimy?” i do podpisu „Odezwę się”),
   z aliasem `kontakt@made4.pl` dla stopki. Zamyka też pkt 11 (mail do zgłoszeń).
5. **Lista zgłoszeń w adminie:** później. W wersji 1 zgłoszenie zapisuje się w bazie i idzie WhatsAppem + mailem; bez widoku w panelu.

## Teksty — dyktowane odpowiedzi i szkice (15.10 wieczór)

### 1. Hero
**Dyktat (zapis fonetyczny, odczyt):** „Latanie to jest praca z ciałem [usłyszane: „ścianą”], gdzie musimy zwrócić
uwagę na naszą mobilność, pozwolić, żeby… [brak polskiego określenia, ciężko przetłumaczyć] *tension becomes
intention*.” Przycisk: **„Umów zajęcia”**, u dołu ekranu — bardziej rzuca się w oczy i zostaje więcej miejsca.
**Szkic:** H1 „Latanie to praca z ciałem.” Podtytuł: „Uczę uważności na własną mobilność, aż napięcie zamieni się
w intencję.” Motto po angielsku jako drugi wiersz albo podpis: „Tension becomes intention.” CTA „Umów zajęcia”
na dole pierwszego ekranu; na telefonie przyklejone do dołu (zgodne z rekomendacją).

### 2. Jak to działa
**Dyktat (odczyt fonetyczny):** „Umawiamy się na konkretną godzinę latania, spotykamy się [usłyszane: „w stronę”,
odczyt: wcześniej], żeby się przygotować, więc potrzebujemy pół godziny [„po czasu”], żeby [„kombinować”, odczyt:
założyć kombinezon], dobrać kask [„czas”], omówić, co będziemy robić.” Część o locie, omówieniu po locie i playerze — w toku.
**Szkic (krok 1–2):** „1. Umawiamy godzinę lotu. 2. Spotykamy się pół godziny wcześniej: kombinezon, kask
i omówienie, co dziś robimy.”
**Dyktat c.d.:** „Po locie możesz pobrać [usłyszane: „mogę wpływać”] sobie nagrania z e-maila. A player zrobił
interakcję do…” (urwane — dokończyć o playerze).
**Szkic (krok 3):** „3. Po locie nagrania przychodzą do Ciebie mailem.”
**Dyktat c.d.:** „Uczeń może przejrzeć, jak wyglądają pozycje. Opis tego, jak [lecieć] na pozycji.”
**Szkic sekcji 2 (całość):**
1. Umawiamy godzinę lotu.
2. Spotykamy się pół godziny wcześniej: kombinezon, kask i omówienie, co dziś robimy.
3. Po locie nagrania przychodzą do Ciebie mailem.
4. W playerze 3D oglądasz pozycje, nad którymi pracowaliśmy, z każdej strony i z opisem, jak ją lecieć.

## Makieta strony głównej (16.10, w nocy)

`site/makieta/index.html` (+ `figa.webp`, przycięte nad logo FlySpot na koszulce — decyzja 8). Teksty tylko te,
które właściciel podyktował (Hero, Jak to działa) i z decyzji (IBA od 2019, „napisz o cenę”, UX copy z
`kiedy-lecimy-flyspot.md` bez obietnicy czasu). Reszta w czerwonych ramkach „do podyktowania”, grafiki AI jako
placeholdery. Opinie pominięte (decyzja 10). „Kiedy lecimy?”: przykładowe godziny w JS, WhatsApp składa
gotową wiadomość, „Wyślij mailem” wyłączone do czasu backendu. Na telefonie „Umów zajęcia” przyklejone do dołu.
Podgląd: `python3 -m http.server 8099` w korzeniu repo → `/site/makieta/`.

### 3. Oferta — kafel 1: Zajęcia indywidualne
**Dla kogo (dyktat):** „Dla każdego, kto chce nauczyć się latać albo rozwijać swoje umiejętności latania w tunelu albo podczas skoków.”
**Szkic:** „Dla każdego, kto chce nauczyć się latać albo rozwinąć latanie: w tunelu i w skokach.”
**Ile trwa (dyktat):** „30 min zajmuje nam przygotowanie, rozgrzewka i plan. Latanie w tunelu to co najmniej 10 min,
zwykle w 2,5–5-minutowych sesjach, między którymi możesz jeszcze coś poprawić. I zwięzły debriefing. Jako bardziej
zaawansowany możemy umawiać się na kilka sesji jednego dnia.”
**Szkic:** „Pół godziny przygotowania: rozgrzewka i plan. Potem co najmniej 10 minut w tunelu, zwykle w sesjach po
2,5–5 minut. Między nimi poprawiamy, co trzeba. Na koniec krótki debriefing. Jeśli latasz już dobrze, możemy
umówić kilka sesji jednego dnia.”
Uwaga: „rozgrzewka” warto dopisać też do kroku 2 w „Jak to działa”.
**Decyzja:** krok 2 w „Jak to działa” z rozgrzewką: „Spotykamy się pół godziny wcześniej: kombinezon, kask, rozgrzewka
i omówienie, co dziś robimy.” (makieta poprawiona)
**Minuty we FlySpocie (dyktat, odczyt):** „Ja załatwiam [usłyszane: „ją złasiłam”] za ciebie rezerwację. Jak masz
własny pakiet, możesz zrobić to sam.”
**Szkic:** „Rezerwację w tunelu załatwiam za Ciebie. Masz własny pakiet minut? Możesz zarezerwować sam.”
**Gdzie (dyktat):** „Stacjonuję w Warszawie, ale możemy umówić [usłyszane: „omówić”] się również na dłuższe zajęcia
w Gdańsku, Katowicach.”
**Szkic:** „Na co dzień latam w Warszawie. Na dłuższe zajęcia możemy umówić się też w Gdańsku albo w Katowicach.”
**Cena (dyktat):** „Generalnie zajęcia kosztują 550 netto, ale może warto dać cenę brutto.”
Rekomendacja: brutto, bo klient indywidualny musi widzieć cenę z VAT. Przy VAT 23% to 676,50 zł; stawka do potwierdzenia.
**Decyzja:** zostaje „napisz o cenę” (550 zł netto tylko do wiadomości, na stronę nie idzie).
**Szkic kafla 1 (całość):** Zajęcia indywidualne. Dla każdego, kto chce nauczyć się latać albo rozwinąć latanie:
w tunelu i w skokach. Pół godziny przygotowania: rozgrzewka i plan. Potem co najmniej 10 minut w tunelu, zwykle
w sesjach po 2,5–5 minut. Między nimi poprawiamy, co trzeba. Na koniec krótki debriefing. Jeśli latasz już dobrze,
możemy umówić kilka sesji jednego dnia. Rezerwację w tunelu załatwiam za Ciebie. Masz własny pakiet minut? Możesz
zarezerwować sam. Na co dzień latam w Warszawie. Na dłuższe zajęcia możemy umówić się też w Gdańsku albo
w Katowicach. Cena: napisz o cenę.
**Decyzja (16.10):** przebieg zajęć z kafla 1 idzie do „Jak to działa” jako oś czasu z ikonami (lucide-static 0.460.0,
wklejone inline): termin → 30 min przed → lot (min. 10 min, sesje 2,5–5 min) → debriefing → nagrania mailem → player 3D.
Kafel 1 na głównej zostaje krótki: dla kogo + miasta + „napisz o cenę”. Makieta poprawiona.
**Zmiana (16.10, właściciel):** na osi czasu same hasła, opis po najechaniu (komputer) albo dotknięciu (telefon,
natywne `<details>`). Hasła: Przygotowanie, Rozgrzewka, Lot (indoor skydiving; usłyszane „jedzenie z los”),
Debriefing, Nagrania na maila, Player 3D tunnel.lab. Opis rozgrzewki do podyktowania. Dłuższy opis zajęć
ze zdjęciami: osobny artykuł/podstrona „Jak wyglądają zajęcia indywidualne” (później), link pod osią.
Pomysł właściciela: redaktor/copywriter (skill) wygładza teksty. Rekomendacja: jeden przebieg po zebraniu
wszystkich odpowiedzi, agent `ecc:marketing-agent` jako redaktor (skraca, ujednolica ton, proponuje hasła),
bez dopisywania faktów; właściciel wybiera wersję.
**Rozgrzewka (dyktat):** „Różnie, nie ma co doprecyzowywać. Trochę mobility [usłyszane: „monolity”], rozciągania i cardio.”
**Opis na osi:** „Trochę mobility, rozciągania i cardio.” (makieta poprawiona)

### Artykuły — decyzja właściciela (16.10)
Artykuły (np. „Jak wyglądają zajęcia indywidualne”, „Wymagania do kursu AFF”) są edytowane w panelu admina
i zapisywane w bazie (Django na `app.made4.pl`), nie jako statyczne pliki w `site/`. Do speca: model artykułu,
edycja w adminie, zdjęcia, render na serwerze (SEO), link ze strony głównej.

### 3. Oferta — kafel 2: Przygotowanie do kursu AFF
**Decyzja:** „FF” = AFF, z rozwinięciem: „AFF (Accelerated Freefall): kurs skoków spadochronowych”. Wymagania do kursu
→ osobny artykuł, research w `docs/artykul-aff-wymagania.md`. Makieta poprawiona.
**Ile tunelu (dyktat):** „Rekomenduję 15 minut, ale to wszystko zależy od Twojego poziomu zaawansowania i tego, jak dobrze
chcesz się przygotować do kursu AFF [usłyszane: „kursów FF”], a poza tym do pozostałych szkoleń [„szkołów”], które
będziesz potem robił jeszcze jako skoczek-student.”
**Szkic:** „Polecam 15 minut w tunelu. Ile naprawdę, zależy od Twojego poziomu i od tego, jak dobrze chcesz się
przygotować: do samego AFF i do szkoleń, które czekają Cię potem jako skoczka-studenta.”
**Poprawka właściciela:** zamiast „jako skoczka-studenta” → „w skokach po zdanym kursie AFF”.
**Szkic (poprawiony):** „Polecam 15 minut w tunelu. Ile naprawdę, zależy od Twojego poziomu i od tego, jak dobrze chcesz
się przygotować: do samego AFF i do skoków po zdanym kursie.”
**Co ćwiczymy (dyktat, odczyt):** „To, co jest potrzebne podczas kursu AFF [„EFF”]. Skupiamy się na przygotowaniu do
samego kursu, czyli obroty, latanie do przodu i do tyłu, symulacja wyciągnięcia pilocika i delta do rozejścia.
Możesz poszukać w internecie, co jest potrzebne do kursu AFF, to my to wszystko przećwiczymy.”
**Szkic:** „Ćwiczymy to, czego wymaga kurs: stabilną pozycję, obroty, latanie do przodu i do tyłu, symulację wyciągnięcia
pilocika i deltę do rozejścia.” (z researchu dodane: stabilna pozycja; do akceptacji: salto w tył, sygnały ręczne)
**Kafel 2 na głównej:** „Polecam 15 minut w tunelu przed kursem. Ćwiczymy obroty, latanie do przodu i do tyłu,
wyciągnięcie pilocika i deltę do rozejścia.”
**Decyzja:** dopisane z researchu: stabilna pozycja, salto w tył, reagowanie na sygnały instruktora.
**Kafel 2 (ostatecznie):** „Polecam 15 minut w tunelu przed kursem. Ćwiczymy stabilną pozycję, obroty, latanie do przodu
i do tyłu, salto w tył, wyciągnięcie pilocika, deltę do rozejścia i reagowanie na sygnały instruktora.”

### 3/4. Dzieci (kafel 3 i sekcja 4)
**Od ilu lat (dyktat):** „Od 3. roku życia.”

## Sesja pytań 20.10 — decyzje

1. **Hero = montaż z prawdziwych nagrań** (artefakt „Made4 Hero z nagrań”, https://claude.ai/artifact/JPc9sgHfKzYsJz8hzda6CM):
   pełnoekranowe wideo w pętli 22 s, 6 rozdziałów z podpisem (Szkolenie, Z dzieckiem, Coaching w tunelu, Wysoko
   w tunelu, Przed lotem, Zawody FS), osobny plik na komputer i telefon, pauza, lekki zoom przy scrollu.
   **Klipy z Higgsfielda odrzucone** („nie są akceptowalne, sporo błędów”) — warianty A/B z `site/hero/` nie idą na stronę.
   Pliki montażu (`hero_desktop.mp4`, `hero_mobile.mp4`, plakaty) są tylko w artefakcie — pobrać przy implementacji.
   Właściciel nie wie, jak nagrania wyglądają na prawdziwej stronie → sprawdzić jakość i wagę na telefonie i komputerze.
2. **Oferta:** trzy kafle równo (indywidualne, AFF, dzieci), żaden nie dominuje.
3. **Ruch:** efekt w hero, reszta subtelna (pojawianie się sekcji, oś czasu „Jak to działa”).
4. **Grafiki AI:** realistyczne, tylko tam, gdzie brak własnych zdjęć.
5. **Nagłówek hero:** „Naucz się latać w tunelu” (jak w montażu). „Latanie to praca z ciałem” i „Tension becomes
   intention” → motto w „Jak to działa” albo „O mnie”.
6. **Zakres v1: pełna mapa od razu** — główna, podstrona na każdą ofertę, Dzieci, O mnie, publiczne Loty 3D,
   artykuły z panelu admina, polityka prywatności. Konsekwencja: najpierw migracja studia na `app.made4.pl`
   i backend w Django (zgłoszenia, terminy FlySpot, model artykułu); publikacja nadal naraz (decyzja 6 z 15.10).
7. **O mnie:** Figa (zdjęcie główne), biegi górskie i góry, freediving. Bez TVP Info i zawodów w tej sekcji.
8. **FAQ (pytania; odpowiedzi do podyktowania):** Czy muszę mieć kondycję? Co ubrać i co zabrać? Ograniczenia:
   wiek, waga, zdrowie. Ile minut na start?
9. Krok 4 „Jak to działa” (player) ma już szkic z 15.10 — nie dopytywać ponownie.
10. **Formularz:** imię, telefon (wymagane) + termin z FlySpotu, poziom (pierwszy raz / kilka razy / regularnie),
    wiadomość. Bez pola „kto leci / oferta” — ofertę bierzemy z przycisku kafla, z którego przyszło zgłoszenie
    (jeśli był), inaczej pomijamy.
11. **WhatsApp:** krótka wiadomość po imieniu: „Cześć Rafał, chcę umówić zajęcia[: oferta]. Poziom: [poziom].
    Proponowany termin: [slot]. [wiadomość] [imię]” — puste części pomijane.
12. **Dzieci — tematy (treść do podyktowania):** czego dziecko się nauczy, gdy dziecko się boi, co rodzic musi
    wiedzieć, rodzic przy szybie.
13. **Wzorce:** asystent wyszukuje 5–6 stron premium (tunele, trenerzy, szkoły sportów), pokazuje na jednej stronie,
    właściciel ocenia → dopiero makieta v2. Strona ze zrzutami (20.10): https://claude.ai/artifact/VEkApf8sebMRP3HYo4pFsJ
    — Windwerk, JST Coaching, Surf Simply, The Red Legends, Lattice (Skydive Dubai blokuje boty, pominięte).
    **Ocena właściciela (20.10):** zostaje nasz kierunek — czerwień, układy z dotychczasowych makiet, stylistyka
    nawiązująca do tunnel.lab. Najbliżej mu do **Windwerk** (punkt odniesienia: wideo z prawdziwego lotu z bliska,
    krótkie hasło, przyciski na dole ekranu telefonu, drabinka poziomów). Dopracowanie wyglądu („upiększacze”)
    zostawia asystentowi i skillom projektowym.
14. **Przejście do playera z głównej — karty pozycji i figur:**
    - karta = kadr wybranego waypointu (zdjęcie) + dział + nazwa; na komputerze po najechaniu pętla 2–3 s,
      na telefonie pętla, gdy karta jest na ekranie (bez żywego 3D w kartach — limit kontekstów WebGL);
    - klik → publiczny player (Loty 3D) od razu na tej pozycji/figurze, z opisem i „Umów zajęcia”; ten sam link do relacji;
    - wybór w adminie: obok `published` („visible to everyone”, już jest w `Record`) nowe pole „na głównej” + kolejność; 4–6 kart;
    - **domyślnie kadr = waypoint 1** (domyślna kamera), bez klikania; właściciel może go zmienić w studiu
      w trybie „Okładka” (ramka 4:5, kamera + waypoint, „Zapisz okładkę”; 600×750) → zapis zdjęcia
      i krótkiej pętli (na bazie `src/scene/videoExport.js`); to samo zdjęcie = podgląd linku (og:image).
    - Miejsce na głównej (decyzja asystenta, do zmiany): osobna sekcja „Zobacz w 3D” zaraz po „Jak to działa”,
      pod kartami link „Zobacz wszystkie loty 3D”.

## Makieta v2 (20.10)

`site/makieta/index.html` (v1 zachowana jako `site/makieta/v1.html`), podgląd na telefonie:
https://claude.ai/artifact/UpaCdADxPiK7YKFh8BDkuW. Lokalnie: `python3 -m http.server 8099` → `/site/makieta/`.
- Kolejność: hero (montaż 22 s z artefaktu, rozdziały, pauza) → fakty (od 2019, IBA, FlySpot Warszawa, Gdańsk/Katowice)
  → motto „Latanie to praca z ciałem.” → oś „Jak to działa” → „Zobacz w 3D” (6 kart, nazwy z katalogu Pozycji bazowych,
  kadry = miejsca do wypełnienia z playera) → trzy oferty ze zdjęciami właściciela → Dzieci → O mnie (Figa + biegi,
  freediving, góry) → FAQ (4 pytania) → „Kiedy lecimy?” (pola z decyzji 10, podgląd wiadomości i link do WhatsAppa) → stopka.
- Telefon jak Windwerk: przyciski na dole hero, po zjechaniu przyklejone „Umów zajęcia”, menu rozwijane.
- Zdjęcia: `oferta-*.webp`, `dzieci.webp`, `om-*.webp` z `~/Pictures/Made4_web` (zgody: decyzja 7 z 15.10).
- Do produkcji: wideo hero waży 12,5 MB (komputer) i 6,6 MB (telefon) — przekodować do ~3–5 MB i dodać webm;
  lokalnie brak ffmpeg.
- Otwarte: mail potwierdzający do klienta (decyzja FlySpot 4) wymaga pola e-mail, a formularz z decyzji 10 go nie ma.
- Ramki „do podyktowania”: kafel dzieci, sekcja Dzieci (4 tematy), O mnie (liczby + 3 zdania), odpowiedzi FAQ.

### Teksty u innych (21.10)

Przegląd 16 serwisów (Windwerk, JST, FlySpot z regulaminem, Hurricane Factory, iFLY, Fury i inni): `docs/teksty-wzorce.md`.
Zawiera cytaty ze źródłami, powtarzające się wzorce, szkice po polsku do Dzieci, FAQ i O mnie (fakty w [nawiasach]) oraz fakty FlySpot z paragrafami.
Luki do potwierdzenia przez właściciela są w sekcji 4 tego pliku.

### Hero v3: tryptyk tematyczny, odtwarzany po kolei (pomysł właściciela 22.10) — osobna sesja

**28.10 — zrobione na `claude/hero-trzy-filmy`** (stan i decyzje w `docs/handoff.md`, sesja 28.10). Tematy ustalone
przez właściciela inaczej niż niżej: zajęcia indywidualne, zajęcia dla dzieci, zawody i AFF. Propozycja:
https://claude.ai/artifact/A3WdJkZ5TnhpG57E9Rm4vV. Poniżej opis z 22.10.

**Teraz (makieta v2, artefakt JPc9sgHfKzYsJz8hzda6CM):** `hero_desktop.mp4` ma 1920×1080 i trwa 22 s. To tryptyk
trzech pionowych „szyb”, które grają naraz. Wszystkie trzy pokazują ten sam rozdział, z przesuniętymi cięciami.
Rozdziały wspólne dla obu plików: Szkolenie 0–3 s, Z dzieckiem 3–6, Coaching w tunelu 6–9, Wysoko w tunelu 9–12,
Przed lotem 12–14,5, Zawody FS 14,5–22. Na telefonie jest jeden pionowy montaż o tych samych rozdziałach.

**Pomysł właściciela:**
- Skoro ekran komputera jest podzielony na trzy, każda szyba ma mieć **swój temat**, a nie ten sam film trzy razy:
  1. Pierwsze zajęcia / zajęcia dla dzieci.
  2. Przygotowanie do kursu AFF.
  3. **Dynamic Flying** (nazwa właściciela; ewentualnie przygotowanie do zawodów).
- Szyby **nie grają naraz**. Najpierw gra pierwsza, a druga i trzecia stoją na kadrze. Gdy pierwsza się kończy,
  rusza druga; gdy druga się kończy, rusza trzecia. Potem pętla.
- Właściciel może dostarczyć więcej nagrań.

**Do ustalenia w sesji hero:**
- Które nagrania idą do której szyby.
- Czy są nagrania AFF i Dynamic Flying. Zawody FS w obecnym montażu pochodzą z artefaktu; źródło trzeba ustalić.
- Telefon: jeden pionowy film z trzema tematami po kolei?
- Czy „Dynamic Flying” to nowa oferta, czy kafel „zajęcia indywidualne”. Kafle mają dziś: indywidualne, AFF i dzieci.
- Przed wyborem: 2–3 warianty na jednej stronie (rytm, długość zakładki, kadr postoju, podpisy nad szybami).

**Propozycja techniczna (nie decyzja):**
- Trzy osobne pionowe pliki, po jednym na szybę, zamiast jednego tryptyku. Wtedy JS steruje startem, a postój
  pokazuje `poster`, czyli kadr.
- Zakładka (start następnego przed końcem poprzedniego) około 0,5–1 s.
- Docelowa waga całości 3–5 MB plus webm.

**Narzędzia:** systemowego ffmpeg brak, ale działa ffmpeg z Remotion:
`~/.nvm/versions/node/v22.23.0/lib/node_modules/@remotion/cli/node_modules/@remotion/compositor-linux-x64-gnu/ffmpeg`
(ma libx264, libvpx-vp9 i libaom; obok jest `ffprobe`, uruchamiany z `LD_LIBRARY_PATH` na ten katalog).

**Materiały:**
- `~/Pictures/Made4_web/tunnel/`: IMG_3264–3272 to trening na ziemi, IMG_3276 to lot z kursantem,
  IMG_3294 i 3296 to dzieci, P1036006 i 6010 to poczekalnia.
- `~/Pictures/Made4_web/Sample/`: 5 nagrań ekranu z 14–15.10.
- `generated/` to Higgsfield — odrzucone, nie używać.

**Decyzja 22.10 (Dzieci 2):** nie piszemy, co się dzieje, gdy dziecko chce wyjść z tunelu, ani co z opłaconymi minutami.
Temat „Gdy dziecko się boi” zamieniony na „Dziecko czuje się bezpiecznie”: „Pracuję z dziećmi tak, żeby czuły się bezpiecznie,
opowiadam o wszystkim” (właściciel: takie sytuacje raczej nie następują). Pkt 3 sekcji 4 w `teksty-wzorce.md` nieaktualny.

**Teksty 22.10 w makiecie (runda pytań):** Dzieci 1–4 i FAQ 1–4 wstawione. Rodzic: bez zdania o podpisie i o wzroście;
spóźnienie z dopiskiem o opłacie wg cennika FlySpot; rodzic przy szybie komory; film od FlySpot (kasowany po 7 dniach).
FAQ: kondycja „uspokój + prawda”, ubiór krótko, ograniczenia główne + link do FAQ FlySpot, minuty w skali (pierwszy raz 10 / trening od 10 / AFF 15).

**O mnie 22.10:** właściciel **nie ma uprawnień IBA** — usunięte z hero, paska faktów i O mnie (nazwy certyfikatu nie podał;
w dyktacie padło coś jak „Tunnel Instructor Class A, Spotter”, niepotwierdzone). Liczby z szacunku właściciela:
lata od 2019 (jak instruktor); **1700+ godzin w tunelu** (80 h pracy/mies., co 2 h pół godziny w tunelu = 20 h/mies. × 12 × 7 lat
≈ 1680 h + ~100 h coachingów i własnego latania); **20 000+ osób w tunelu** (40 grup/mies. × 10 osób × 80% × 12 × 7 ≈ 26 900,
zaokrąglone w dół; podpis „osób w tunelu”, nie „kursantów”, bo to głównie grupy). Szkice w `teksty-wzorce.md` z „IBA” nieaktualne.

**Decyzje 23.10 (formularz, przed budową):**
- Bez maila potwierdzającego i bez pola e-mail. Potwierdzeniem jest wiadomość na WhatsAppie (zamyka konflikt decyzji FlySpot 4 z decyzją 10).
- Przy formularzu: „odezwę się w ciągu 24 godzin” (makieta poprawiona).
- Przy wolnych terminach tylko dzień i godzina, bez cen FlySpot.
- Lista zgłoszeń w panelu admina (decyzja asystenta). Oferta FlySpot do slotów: ID z `docs/kiedy-lecimy-flyspot.md`.
- Ostatnie teksty (jak uczysz, 3 podpisy w O mnie, zdanie na kafel Dzieci) uzupełniamy w trakcie budowy; ramki „do podyktowania” zostają do publikacji.
- Właściciel: „chcemy, żebyś już zbudował stronę” — start budowy od kawałka 1 (migracja na `app.made4.pl` + backend).

## Makieta v3 (23.10): przegląd taste-skill, warianty A i B, szerokość

Ostatnie podejście designerskie przed budową (życzenie właściciela 23.10). Skill `design-taste-frontend`
(taste-skill v2, repo Leonxlnx/taste-skill; to jedyny skill w tym repo, zainstalowany 23.10) w trybie
„przegląd istniejącej strony”: pomiar v2 inspektorem w Chrome (1440/768/390), krytyka zrzutów, kierunek
wylosowany z `--keep palette,type` (seed 1810222020, „Loud and flat”).
Tablica porównawcza: https://claude.ai/artifact/TSttpbcaTrTqPqHGXGBCaA (v2 obok A i B, komputer/telefon,
szerokość). Pliki: `site/makieta/v3a.html`, `site/makieta/v3b.html`; v2 (`index.html`) bez zmian.

- **v2 w pomiarze:** 15 błędów, 9 ostrzeżeń. Najważniejsze: Plex Mono w 21% tekstu, „01 / 06”, 13 rozmiarów
  pisma, gradienty, cienie i rozmycie, cienkie linie i ramki 1 px, FAQ z pustą połową ekranu, na telefonie
  przycisk WhatsApp wychodził poza ekran (pola formularza ucięte), biały napis na czerwieni 3,9:1.
- **A „Porządek”** (rekomendacja asystenta): układ, rytm i teksty v2; dwa kroje (Syne, DM Sans), pięć
  rozmiarów, kafle w tonie zamiast ramek, ciemny napis na czerwonych przyciskach (5,0:1, jak „Zaloguj się”
  w studiu), FAQ w dwóch kolumnach, oś bez linii, stopka z nazwą Made4 na całą szerokość, wejście sekcji przy
  przewijaniu. Pomiar: 4 błędy do obrony (H1 w 3 liniach na telefonie i tablecie, przyklejony przycisk
  zasłania tekst przy przewijaniu, inspektor bierze link w FAQ za etykietę).
- **B „Plakat”**: pola koloru zmieniane rozdziałami (pasek nawigacji bierze kolor pola), liczby na
  stopniowanych kaflach, motto schodkami na czerwieni z kadrami z montażu, rozkład zajęć na bilecie,
  „Zobacz w 3D” jako plakat z nazw pozycji (najechanie podmienia kadr z playera), wielkie słowo „Zajęcia”
  i trzy pola koloru, Dzieci ze zdjęciem spod krawędzi, O mnie w duotonie (kolor po najechaniu),
  zgłoszenie jako bilet do oderwania, numer WhatsApp jako nagłówek stopki. 14,6 ekranu (A: 9,4).
- **Kadry 3D** w obu wariantach: prawdziwe zrzuty studia (kopia bazy, domyślna kamera, waypoint 1),
  `site/makieta/p3d-*.webp`. Postać wychodzi w nich mała — przy budowie okładka karty powinna kadrować bliżej.
- **Szerokość (propozycja):** treść do 1600 px, marginesy `clamp(16px, 2,2vw, 32px)` (v2: do 64 px);
  wideo, pasy koloru i stopka od krawędzi do krawędzi. W A przełącznik `?w=1280|1600|full`.
  Zrzuty na 1920 i 2560 px w tablicy.
- **Do decyzji właściciela:** wariant (A / B / A z elementami B), Plex Mono (taste-skill go odrzuca),
  limit szerokości.
- Wideo hero (`hero_*.mp4`, 19 MB) nie jest w repo, leży lokalnie i w artefaktach; przekodowanie przy budowie.

**Decyzje właściciela 23.10 (po tablicy):**
- Do budowy idzie **C = A z sekcjami z B** (`site/makieta/v3c.html`, w tablicy „Otwórz C”): rozkład zajęć na bilecie,
  plakat z nazw pozycji w „Zobacz w 3D”, zgłoszenie jako bilet. Reszta wyglądu jak A (bez czerwonego motta,
  kafli z liczbami i koloru paska wg sekcji); stopka z nazwą Made4 (numer w stopce odrzucony).
- „Jak to działa” = **oś z ikonami** (z A; bilet z rozkładem odrzucony). „Zobacz w 3D” = **plakat z nazw pozycji**
  (z B; rząd kart odrzucony) — **do dopracowania przy budowie** (inspektor: na 1440 px lewa połowa z nazwami,
  prawa z kadrem zostawia 740 px pustego miejsca pod kadrem; kadr ze studia za mały, okładka bliżej).
  `site/makieta/v3c.html` ma już tylko wybrane wersje.
- **Koniec makiet** (właściciel 23.10): następny krok to budowa i wdrożenie na made4.pl, od razu ze wszystkimi
  funkcjami. **Pamiętać o informacji o ciasteczkach** (polityka prywatności + krótka informacja na stronie;
  rekomendacja: tylko niezbędne ciasteczka sesji/CSRF i analityka bez cookies → bez banera zgód, sama informacja).
- **Plex Mono wypada** (Syne + DM Sans). **Treść do 1600 px**, marginesy 16–32 px, tło/wideo/pasy do krawędzi.

## Budowa v1 (23.10 wieczór) — gałąź `claude/strona-www`

Plan z decyzjami D1–D15: `docs/superpowers/plans/2026-10-23-strona-made4.md` (tabela na górze).
Najważniejsze dla właściciela:
- Strona to szablony Django (`server/www/`), nie statyczny `site/index.html` (D1). Makieta przeniesiona
  do `docs/makieta/` (D8); `site/` ma tylko `robots.txt`.
- Formularz: prawdziwe dni i godziny z FlySpot na 14 dni (D9); okno liczy serwer, sloty tylko z tego okna, awaria
  FlySpot zapamiętana na minutę (żeby nie czekać 5 s przy każdym wejściu). „Ostatnie miejsca” poniżej 5 wolnych minut
  w slocie, nie 10 — przy 10 etykieta wisiała na 9 z 13 slotów. FlySpot (Cloudflare) odrzuca domyślny
  podpis Pythona; serwer przedstawia się jako `made4.pl/1.0`, bez udawania przeglądarki. Gdy FlySpot nie
  odpowiada: pole „Preferowany termin”, WhatsApp działa. Zgłoszenie zapisuje się w tle (lista w adminie,
  UTM i źródło), kasowane po 12 miesiącach (D13).
- Hero: tylko mp4 (komputer 1280 px 3,5 MB, telefon 720 px 2,6 MB). WebM wychodził większy przy tej
  samej jakości, więc go nie ma.
- Fonty Syne i DM Sans z własnego serwera (D5); strona nie ustawia ciasteczek (D14), stopka to mówi.
- „Zobacz w 3D” (makieta „Plakat” zatwierdzona 24.10, zastąpiła listę nazw z obracanym kadrem): karuzela kart
  z rekordów z adminu („na głównej” + kolejność, tylko opublikowane, do 6). Karta: okładka 4:5 (ze studia albo
  wgrana w adminie; bez okładki czarne pole), nazwa Syne 800 w dwóch równych wierszach (mniejsza tylko
  wtedy, gdy dłuższy wiersz nie mieści się w szerokości karty), czerwony pas „Otwórz w 3D” z rodzajem i typem
  rekordu. Okładka i pas otwierają player na tym rekordzie. Na końcu kafel „Wszystkie pozycje i figury” z mozaiką
  okładek. Przewijanie to natywny scroll-snap (palec, gładzik), strzałki na komputerze i kropki na telefonie
  tylko go dopinają; bez autoodtwarzania, przy „mniej ruchu” skok bez animacji, bez JS wszystko się przewija
  i linki działają. Wynik rady 23.10: bez Reacta na stronie, dynamika z projektu.
- Polubienia kart (osobny commit, może iść jako osobny PR): serce na okładce zwiększa licznik rekordu
  (`Like`, cel `pose|track|figure|sequence:<slug>`, `POST /api/likes/`, bez ciasteczek, 60 kliknięć na godzinę
  z adresu), liczby startują od zera i nie są nigdzie wymyślane. Które karty polubiłeś, pamięta tylko przeglądarka
  (localStorage); bez kont serwer nie wie, czy cofający wcześniej polubił, więc przed nabijaniem chroni tylko limit
  na adres. Polityka prywatności ma o tym jedno zdanie.
- Publikacja Toru, Figury albo Sekwencji publikuje jej zależności (D11), tylko w chwili publikacji — późniejsze
  zapisy nie wracają publikacji cofniętej przez autora. Zależność może być cudza (wspólna biblioteka): publikacja
  Figury upublicznia też cudzy Tor, z którego korzysta, inaczej oglądający dostałby pustą Figurę.
- Publiczny player: `app.made4.pl` dla niezalogowanego (D12), link `?pose|track|figure|sequence=<slug>`,
  znaczniki og z okładką dla WhatsAppa.
- Polityka prywatności: szkic z faktów (D15), bez ramki na stronie — właściciel czyta przed scaleniem. Zgłoszenia
  starsze niż 12 miesięcy kasuje `manage.py purge_inquiries` przy każdym wdrożeniu i przy nowym zgłoszeniu.
  Analityki brak (D4).
- Przed scaleniem właściciel dopisuje `MEDIA_ROOT` i `MEDIA_URL` na serwerze: `docs/deploy-mydevil.md` §8.
