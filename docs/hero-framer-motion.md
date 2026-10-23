# Hero: Motion (dawniej Framer Motion) — druga propozycja i uzgodnienie z dokumentem właściciela

Obok `docs/hero-higgsfield.md` (film AI, 5 ujęć). Spisane 15.10.2026. Źródła: research biblioteki Motion
i **dokument właściciela** „tunnel.lab — Hero z Motion (Framer Motion) + Claude Code”
(https://claude.ai/artifact/Nj4Us98RgguSJbqR5eipzh, przeczytany 15.10).

**Najważniejsze zdanie:** Motion nie generuje obrazu ani filmu. To biblioteka, która *porusza tym, co już
jest na stronie*. Higgsfield jest źródłem treści, Motion sposobem jej pokazania. Dokument właściciela mówi
to samo: wariant 1 to film z Higgsfielda przewijany scrollem, wariant 2 to warstwy ilustracji bez wideo.
Obie drogi z 15.10 **nie wykluczają się — składają się w jedno hero**.

## Co to jest (stan sprawdzony 15.10.2026)

- Framer Motion od końca 2024 r. nazywa się **Motion** (motion.dev). Pakiet npm `motion` 14.2.0, MIT,
  darmowy. Działa **bez Reacta**: `import { scroll, animate, inView } from "motion"`, także z CDN w zwykłym
  HTML (`https://cdn.jsdelivr.net/npm/motion@14.2.0/+esm`). Wersja React: `motion/react` (`useScroll`,
  `useTransform`, `useSpring`, `useMotionValueEvent`).
- `scroll()` (3,8 kB) wiąże animację z postępem przewijania 0–1; na Chrome/Edge przez `ScrollTimeline`
  (akceleracja sprzętowa, bez pomiarów w JS). Przypinanie przez `position: sticky`, jak u nas. Opcje:
  `target`, `offset: ["start start", "end end"]`, `container`, `axis`. Klatki kluczowe w czasie: `times`.
- **Nie ma „API” w sensie usługi** — bez konta, kluczy i kredytów. Płatne **Motion+** (licencja Solo,
  jednorazowa; cena ładuje się skryptem, do odczytania w przeglądarce): przykłady, komponenty premium
  (Cursor, Ticker, Carousel, Curtains), sekcje Motion UI, AI Kit (skille `/motion`, `/motion-audit`).
  Do hero niepotrzebne. **Motion Studio** (edytor wizualny) wymaga bundlera, w `site/` go nie ma.
- Nie mylić z **Framer** (kreator stron z hostingiem, Scroll Transforms, komponenty „Scroll Sequences”):
  oznaczałby przenosiny made4.pl na ich hosting. Nie rozważamy.

## Dokument właściciela z 15.10 — co proponuje

1. **Jeden komponent, dwa warianty:** (1) film scrub na komputerze (`<video>`, `currentTime` z postępu
   scrolla, MP4 kodowane z `-g 1`, cel 3–5 MB desktop i < 2 MB mobile); (2) „Motion bez wideo” na telefonie,
   przy `prefers-reduced-motion` i słabym łączu: trzy warstwy (tuba SVG, smugi powietrza SVG, wycięta postać
   flyera WebP) w paralaksie, flyer faluje w pętli i przechyla się za myszą na sprężynie.
2. Wybór wariantu: szerokość ≤ 768 px albo ograniczony ruch → warstwy; inaczej film.
3. Higgsfield: jeden klip 8 s 16:9 (instruktor unosi się, jedna wolna beczka brzuch–plecy, kciuk w górę,
   kamera nieruchoma, bez cięć, paleta granat/cyjan/pomarańcz) plus 6 s pętla tła bez ludzi.
4. Zasady Motion: tylko `transform`/`opacity` przez motion values, nigdy `setState` przy scrollu; sticky
   zamiast pin; sprężyna jako „bezwładność”.
5. Lista kontrolna: 1440 px i 390 px, emulacja reduced-motion, telefon nie pobiera MP4 (Network),
   Lighthouse mobile LCP < 2,5 s i CLS ≈ 0, kontrast WCAG AA na najjaśniejszej klatce.
6. Tabela typowych błędów (skaczące wideo = rzadkie klatki kluczowe, sticky psuje `overflow` u przodka,
   iOS nie dekoduje przed `play()`, drganie przy zbyt sztywnej sprężynie).
7. Skill `tunnel-lab-hero` do Claude Code z całością powyższego.

## Uzgodnienie: co bierzemy, co robimy inaczej i dlaczego

**Bierzemy z dokumentu:**
- **Podział komputer = film, telefon = warstwy.** Znika drugi komplet generacji 9:16 (podwójne kredyty,
  ryzyko nr 5 w `hero-higgsfield.md`) i scrubowanie 100+ klatek na słabych Androidach (ryzyko nr 6).
  Ścieżka „sekwencja mobile” w `scroll-hero.js` staje się zbędna; tryb „tylko poster” zastępują warstwy.
- **Najpierw jeden klip testowy 8 s** (≈ 40 kredytów), potem dopiero 5 ujęć. Zasady klipu (kamera
  nieruchoma, jeden ciągły ruch, ciemne tło pod tekst) obowiązują też w 5 ujęciach.
- Lista kontrolna i tabela błędów — jako kryteria odbioru (poniżej w „Co dalej”).
- Cienki pasek postępu: mamy już `--hero-p`, to jedna linia CSS (`transform: scaleX(var(--hero-p))`).
- Przechylenie flyera za myszą w wariancie warstw: tylko mysz, na telefonie nieaktywne, więc nie kłóci się
  z briefem „tylko scroll”.

**Robimy inaczej (fakty z repo, nie gust):**
- **Bez Reacta, Vite i TypeScriptu dla strony publicznej.** Dokument zakłada „frontend tunnel.lab stoi na
  React” i `npm create vite@latest tunnel-lab`. W repo React 18 + Vite 5 (bez TS) to studio pod `/lab/`;
  strona w korzeniu domeny to statyczny `site/index.html`, kopiowany rsynciem na produkcję. Hero piszemy
  w tej samej bibliotece, ale wersji vanilla (`scroll`, `animate`). Gdyby strona publiczna stała się
  Reactem, odpowiedniki są 1:1:

  | Dokument (React) | U nas (vanilla `motion`) |
  | --- | --- |
  | `useScroll({ target, offset })` | `scroll(cb lub animacja, { target, offset })` |
  | `useTransform(p, [0, 0.3], [1, 0])` | `animate(el, { opacity: [1, 1, 0, 0] }, { times: [0, 0, 0.3, 1], ease: "linear" })` przekazane do `scroll()` |
  | `useMotionValueEvent(p, "change", fn)` | `scroll(p => fn(p))` |
  | `useSpring(p, …)` (bezwładność) | brak w `scroll()`; natywny scroll jest już płynny; w razie życzenia 5 linii lerp w rAF |
  | `useReducedMotion()` | `matchMedia("(prefers-reduced-motion: reduce)")` |
  | `motion.h1 style={{ y }}` | `scroll(animate("h1", { y: [...] }, …), …)` |

- **Klatki na `<canvas>` zamiast `<video>.currentTime`.** Zmierzone 15.10 na 8 s wycinku prawdziwego
  nagrania z tunelu (`IMG_3276.MOV`, 30 fps):

  | Wariant | Waga |
  | --- | --- |
  | źródło 1920 px, crf 18 | 7,2 MB |
  | dokument, desktop: `-g 1`, 1600 px, crf 24 | 34 MB |
  | dokument, mobile: `-g 1`, 900 px, 24 fps, crf 27 | 9,7 MB |
  | zwykły GOP `-g 10`, 1600 px, crf 24 | 11 MB |
  | nasz `frames.sh`: 120 × WebP 1280 px, q78 | 25 MB (≈ 200 kB/klatka) |

  Cel z dokumentu (3–5 MB przy `-g 1`) wymagałby ok. 15 kB na klatkę, czyli ~10× mniej niż to nagranie.
  Animacja o płaskich kolorach kompresuje się dużo lepiej, ale o ile, pokaże dopiero pierwszy klip z
  Higgsfielda (próba symulacji przez odszumienie nagrania nic nie zmieniła). Decyzja: zostajemy przy
  klatkach (bez pułapki iOS, ten sam kod wszędzie, ładowanie progresywne, rysowanie najbliższej
  załadowanej klatki), a wagę zbijamy dźwigniami: 80 klatek zamiast 120 na 8 s (scrub nie potrzebuje
  30 fps), 1280 → 1080 px, jakość 78 → 65. `-g 1` MP4 wraca do gry tylko, gdy klatki wyjdą cięższe od
  niego na prawdziwym klipie.
- **Paleta.** Dokument proponuje granat `#0a1230`, cyjan `#5ee0ff`, pomarańcz `#ff8a3d` i mówi „kolory
  klipu wyznaczą paletę całego hero”. Strona ma już paletę na produkcji (`site/index.html`): ciepła czerń
  `#0a0908` / `#191310`, czerwień `#ef3b24`, krem `#f3ece3`, szarość `#9c9490`. **Decyzja właściciela:**
  klip generujemy w palecie strony (rekomenduję) albo przyjmujemy paletę z dokumentu i przemalowujemy
  resztę strony. Prompt klipu dostanie tę paletę, którą wybierzesz.
- **Teksty** „Lataj jak ptak. Bez skakania z samolotu.” i „Zarezerwuj lot z instruktorem” traktuję jako
  robocze: teksty strony piszemy razem (zasada z `docs/strona-www.md`). Obecny CTA to „Zarezerwuj lot”
  → WhatsApp.
- **Styl klipu:** dokument pisze „Pixar-like”, brief z 14.10 „nie pełny Pixar”, styl A (toy/clay).
  Zostaje styl A i bloki promptów z `hero-higgsfield.md`; zasada „bez prawdziwych twarzy i logo” wspólna.
- **Jedna scena w warstwach zamiast 5 ujęć.** Wariant 2 dokumentu to jedna scena (tuba, powietrze,
  flyer). Przyjmuję to dla telefonu. Historia 5 ujęć zostaje w filmie na komputerze. Jeśli po makiecie
  właściciel uzna, że warstwy wystarczą także na komputerze (mój wcześniejszy wariant W1: 5 ujęć jako
  warstwy), klipy odpadają w ogóle.
- **Skill `tunnel-lab-hero`:** na tym komputerze nie ma go w `~/.claude/skills/synced/`, w repo nie ma
  `.claude/skills`. Nie zakładam go: spec hero to `docs/hero-*.md`, a pamięć sesji wskazuje na nie. Jeśli
  skill zsynchronizuje się z claude.ai, przy sprzeczności (np. „Vite + React + TS”) wygrywa stan repo.
- Prompty 1–4 z dokumentu są pisane pod świeży projekt Vite. U nas: prompt 1 = `site/hero/` (zrobione
  inaczej), prompt 2 (SVG tuby i powietrza) = do zrobienia przy warstwach, prompt 3 (wycięta postać) =
  z character sheetu, prompt 4 (test 1440/390 + reduced-motion) = `scratchpad/shots.mjs` z Playwrightem,
  dopisać emulację reduced-motion i sprawdzenie, że telefon nie pobiera klatek filmu.

## Jak wygląda docelowe hero (po uzgodnieniu)

- **Komputer (≥ 769 px, bez reduced-motion):** `site/hero/scroll-hero.js` bez zmian w zasadzie działania,
  klatki z `frames.sh`; nakładki (tytuł, CTA, pasek) animowane Motion `scroll(animate(...))` albo, jak
  dziś, klasami `is-on` z `data-from`/`data-to` (mniej kodu, zostaje).
- **Telefon / reduced-motion:** sekcja warstw: `tunnel.svg` + `airflow.svg` (rysuję w SVG, < 20 kB każda)
  + `flyer.webp` z alfa (postać z character sheetu, tło usunięte `rembg`); paralaksa przez
  `scroll(animate(layer, { y: [...] }, …), { target })`, pętla falowania `animate(flyer, { y: [0, -14, 0] },
  { duration: 3, repeat: Infinity, ease: "easeInOut" })`, przechył za myszą tylko dla `pointerType ===
  "mouse"`; przy reduced-motion warstwy stoją. Warstwy mają 120 % wysokości (`inset: -10% 0`), żeby przy
  przesunięciu nie było widać krawędzi.
- **Wybór:** `matchMedia("(max-width: 768px)")` lub reduced-motion → montujemy warstwy i **nie ładujemy
  żadnej klatki filmu**; inaczej film. Jeden plik HTML, dwie sekcje, jedna widoczna.
- Biblioteka: `site/vendor/motion-14.2.0.js` (pobrany bundle `+esm`, strona nie zależy od CDN) albo CDN
  z przypiętą wersją. Sam `scroll()` + `animate()` to kilkadziesiąt kB; bez bundlera, `type="module"`.

Szkic kodu warstw (vanilla):

```html
<section class="hero-layers">                 <!-- height: 100svh; overflow: hidden; perspective: 900px -->
  <img class="layer back" src="layers/tunnel.svg" alt="">
  <img class="layer mid"  src="layers/airflow.svg" alt="">
  <div class="flyer"><img src="layers/flyer.webp" alt="Instruktor w kombinezonie i kasku unosi się w tunelu"></div>
  <h1>…</h1> <a class="hero-cta" href="https://wa.me/48531356412">Zarezerwuj lot</a>
</section>
<script type="module">
  import { scroll, animate } from './vendor/motion-14.2.0.js';
  const sec = document.querySelector('.hero-layers');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!still) {
    const over = { target: sec, offset: ['start start', 'end start'] };  // sekcja wyjeżdża do góry
    scroll(animate('.layer.back', { y: [0, 80] },    { ease: 'linear' }), over);
    scroll(animate('.layer.mid',  { y: [0, -160] },  { ease: 'linear' }), over);
    scroll(animate('.flyer',      { y: [0, -320], rotate: [0, 25] }, { ease: 'linear' }), over);
    animate('.flyer img', { y: [0, -14, 0] }, { duration: 3, repeat: Infinity, ease: 'easeInOut' });
  }
</script>
```

## Porównanie dróg (po uzgodnieniu to już nie „albo”, tylko „co na którym urządzeniu”)

| | Film (Higgsfield → klatki) | Warstwy (Motion) |
| --- | --- | --- |
| Co widzi odbiorca | prawdziwy ruch ciała | żywa ilustracja: paralaksa, falowanie, przechył |
| Gdzie | komputer | telefon, reduced-motion; opcjonalnie wszędzie |
| Kredyty | 1 klip testowy ≈ 40; 5 ujęć: rzędu 300–500 (bez 9:16) | 1–2 obrazy postaci: do ~20 |
| Waga | do zmierzenia na pierwszym klipie; dźwignie: liczba klatek, szerokość, jakość | < 100 kB SVG + ~100–200 kB WebP postaci |
| Ryzyko | artefakty ruchu, waga klatek | brak ruchu ciała |

## Werdykt rady (LLM Council, 15.10 wieczór)

Pięciu doradców + recenzje + przewodniczący. **4:1 za B (warstwy Motion) jako hero na telefon i komputer;
film z Higgsfielda jako opcjonalny dodatek**, dopiero gdy właściciel zaakceptuje still i scenę warstw,
a mimo to powie „brakuje ruchu” — wtedy jeden klip 8 s ze zatwierdzonego stilla, pomiar wagi, scrub na
komputerze. Powody zgodne: ruch z bio IG/TikTok = telefon, a telefon i tak dostaje warstwy; trial 3 dni
i kredyty to najdroższy test gustu; wspólny pierwszy krok to still za kilka kredytów. Spór nierozstrzygnięty:
twarz Rafała vs bajka clay (rodzic ufa człowiekowi; brief mówi clay). Ślepe plamki: brak miary sukcesu
(klik „Zarezerwuj”), przeglądarki wbudowane IG/TikTok nieprzetestowane, licencja komercyjna Higgsfield,
trzecia droga = mocny kadr + krótka pętla `<video>`. **Pierwszy krok:** 3–5 filmów referencyjnych od
właściciela z jednym zdaniem „co mi się w tym podoba”; do tego czasu bez triala.

## Co dalej

1. **Właściciel:** 3–5 filmów referencyjnych (po zdaniu, co w nich działa), paleta (strony czy z dokumentu).
   Trial Higgsfield dopiero po akceptacji stilla i sceny warstw.
2. **Ja, po autoryzacji:** character sheet (styl A, prompt w `hero-higgsfield.md`) → zrzut → jeden klip
   testowy 8 s (prompt z dokumentu przepisany na styl A i wybraną paletę) → `frames.sh` z 80 klatkami →
   prawdziwa waga i wygląd na `site/hero/` → zrzuty desktop → decyzja o 5 ujęciach.
3. **Warstwy:** `tunnel.svg`, `airflow.svg`, `flyer.webp` z character sheetu → sekcja warstw w
   `site/hero/index.html` montowana na ≤ 768 px / reduced-motion → test na prawdziwym telefonie.
4. **Kryteria odbioru** (z dokumentu): 1440 px i 390 px, reduced-motion, telefon nie pobiera klatek,
   Lighthouse mobile LCP < 2,5 s i CLS ≈ 0, kontrast CTA AA na najjaśniejszej klatce; zero błędów w konsoli.
5. Po akceptacji: sekcja do `site/index.html`, PR z base `main`, przy merge'u opis, co zobaczy użytkownik.
