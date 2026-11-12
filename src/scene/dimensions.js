/**
 * Wymiary komory lotu — jedyne źródło prawdy. Wszystko w metrach, skala 1:1.
 *
 * Odniesienie: FlySpot Warszawa — 14 stóp, czyli 4,267 m średnicy. 14 stóp to światowy standard zawodniczy, a reguła FAI 4.2.1
 * wymaga minimum 4,25 m — FlySpot jest więc na standardzie z zapasem 1,7 cm.
 * (Wcześniej stało tu 4,2 m, czyli o 5 cm PONIŻEJ minimum zawodniczego.)
 *
 * Układ współrzędnych: y = 0 to siatka (podłoga lotu), y rośnie w górę.
 * Kąty liczone od +X w stronę +Z.
 */

/** 14 stóp w metrach — realna średnica komory. */
const FOURTEEN_FEET = 14 * 0.3048;

/**
 * Modelowana wysokość komory. Realny tunel ma ~12 m, ale rysujemy tylko odcinek
 * do wysokości linii sędziowskich (5 m, reguła 4.2.2) — wyżej nic się nie
 * dzieje. Pozycje i figury Dynamic mieszczą się w tym zakresie, a pusta rura nad
 * nimi tylko zmniejszała sylwetkę na ekranie. Świadomie NIE jest to skala 1:1
 * po wysokości; średnica zostaje realna, bo od niej zależy proporcja
 * człowiek:komora i to, czy kończyny mieszczą się w szybie.
 */
const HEIGHT = 5;

export const CHAMBER = {
  radius: FOURTEEN_FEET / 2, // 2,1336 m -> 4,267 m średnicy
  height: HEIGHT,
  /**
   * Pierścienie łączące segmenty szyby — konstrukcja, nie Ring zawodniczy.
   * Górny domyka rurę na jej szczycie; bez niego komora wygląda jak ucięta.
   */
  ringHeights: [0, HEIGHT],
  ringRadius: FOURTEEN_FEET / 2 + 0.06,
  ringThickness: 0.05,
  /**
   * Pionowe słupki między panelami szyby. Cienkie celowo: przy 3,5 cm promienia
   * dwanaście słupków czytało się jak waypoint i zabierało uwagę sylwetce, a to
   * ona jest treścią.
   */
  mullionCount: 12,
  mullionRadius: 0.02,
  /**
   * Pierścień siatki wokół komory: kasety z końcami linek pod płytą pokrywową równo z podłogą
   * (US11707689). Model `tunnel-net.glb` (tools/blender-tunnel) ma go od promienia komory do tej
   * szerokości dalej, więc podłoga hali zaczyna się dopiero za nim — inaczej zakryłaby zwężkę.
   */
  netRing: 0.4,
};

/** Kąt środka panelu numer `i` — słupki stoją na granicach paneli, nie na środkach. */
const panelCentre = (i) => ((i + 0.5) / CHAMBER.mullionCount) * Math.PI * 2;

export const DOOR = {
  width: 0.9,
  height: 2.0,
  /**
   * Kąt na obwodzie, liczony od +X. Drzwi siedzą na ŚRODKU panelu, pomiędzy
   * słupkami — wcześniej stały na 0°, czyli dokładnie na słupku, okrakiem na
   * łączeniu dwóch tafli. Panel ma cięciwę 2*r*sin(15°) = 1,10 m, drzwi 0,9 m,
   * więc mieszczą się z zapasem ~10 cm z każdej strony.
   */
  angle: panelCentre(1),
  frameThickness: 0.06,
};

/**
 * Odniesienia sędziowskie z reguł FAI (Indoor Skydiving Dynamic, edycja 2026,
 * punkty 2.5-2.7 i 4.2.2-4.2.3). Bez nich figury Dynamic są nieczytelne, bo są
 * definiowane WZGLĘDEM nich: Snake przecina Sideline sześć razy i Centreline
 * trzy, a Vertical to dwie pełne orbity wokół Ringu.
 *
 * Jedna rzecz jest naszą decyzją, nie regułą: kąt sidelines względem drzwi.
 * Reguła 2.5 ustala tylko, KTÓRA linia jest startowa — ta idąca zgodnie
 * z ruchem wskazówek zegara od drzwi (widok z góry). Przyjmujemy 90°, bo wtedy
 * linia Centreline wypada na ścianie naprzeciw drzwi, czyli w jedynym miejscu,
 * gdzie da się ją fizycznie nakleić.
 */
/**
 * Start Sideline stoi na panelu SĄSIADUJĄCYM z drzwiami, nie w otworze drzwi.
 *
 * Reguła 2.5 mówi tylko, KTÓRA z dwóch sidelines jest startowa: ta zgodnie
 * z ruchem wskazówek zegara od drzwi (widok z góry). Samego kąta względem
 * wejścia nie ustala — 4.2.6 oddaje go organizatorowi, który ma go ogłosić
 * na 90 dni przed zawodami. Bierzemy jeden panel, bo linia w otworze drzwi
 * nie miałaby na czym wisieć.
 */
const START_SIDELINE_ANGLE = DOOR.angle + (Math.PI * 2) / CHAMBER.mullionCount;

/** Centreline: 90° od sidelines (2.6). */
const CENTRELINE_ANGLE = START_SIDELINE_ANGLE + Math.PI / 2;

export const COMPETITION = {
  /**
   * Obie linie jako dane, nie "start plus 180" rozsiane po komponentach — inaczej
   * weryfikator nie ma czego sprawdzać, a reguła 2.5 mówi właśnie o RELACJI
   * między nimi: dwie pionowe linie 180° naprzeciw siebie.
   *
   * Start ZIELONA, przeciwna niebieska — 4.2.2.1 wprost: „For Speed Routines,
   * the Start Sideline must be green and the opposite Sideline blue".
   * Przez jedną sesję stało tu odwrotnie; sprawdzone w wydaniu 2026 reguł
   * i przywrócone razem z obrotem linii (właściciel: zielona przy drzwiach,
   * co pokrywa się z 2.5, bo startowa jest właśnie od strony wejścia).
   */
  sidelines: [
    { angle: START_SIDELINE_ANGLE, color: '#35d07f', role: 'start' },
    { angle: START_SIDELINE_ANGLE + Math.PI, color: '#3b82f6', role: 'finish' },
  ],

  /**
   * Centreline to PŁASZCZYZNA przez środek komory, rozpięta z JEDNEJ pionowej
   * linii na ścianie, 90° od sidelines (2.6 dosłownie: „extending from one (1)
   * vertical line ... 90° offset from the two (2) vertical lighted lines").
   * Rysujemy obie przecięcia ze ścianą, bo z jedną linią płaszczyzny nie widać
   * — a to względem niej Snake liczy swoje trzy przejścia przez środek.
   * To nasze odstępstwo od litery 4.2.4, świadome i tylko wizualne.
   */
  centrelines: [CENTRELINE_ANGLE, CENTRELINE_ANGLE + Math.PI],
  /** Skróty do pierwszej linii z każdej pary; pełne definicje wyżej. */
  get startSidelineAngle() {
    return this.sidelines[0].angle;
  },
  get centrelineAngle() {
    return this.centrelines[0];
  },
  centrelineColor: '#f5c518',

  /** Linie świetlne: od podłogi do szczytu szyby albo 5 m, co mniejsze (4.2.2). */
  lineTop: Math.min(CHAMBER.height, 5),
  lineRadius: 0.012,

  /**
   * Ring: dwa, po jednym na każdej Sideline, 2 m nad siatką, średnica zewnętrzna
   * 15-18 cm, otwór 5 cm (4.2.3). Ring Plane to płaszczyzna pozioma na jego
   * wysokości; na szybie oznaczona paskami min. 50 cm (4.2.3.1).
   */
  ring: {
    height: 2.0,
    outerDiameter: 0.17,
    hole: 0.05,
    // Torus rysuje sie z promienia srodka rurki i jej grubosci. Trzymane jako
    // osobne liczby, a nie wyliczane — dzieki temu weryfikator ma co sprawdzac:
    // 2*(radius+tube) musi dac outerDiameter, 2*(radius-tube) otwor. Zanim ta
    // kontrola powstala, narysowany Ring mial 13,4 cm zamiast 17.
    radius: 0.055,
    tube: 0.03,
    planeMarkLength: 0.5,
  },
};

/**
 * Wysokość, na której leci flyer w pozycji belly. Realnie kilka metrów nad
 * siatką; 1,5 m to wygodny punkt do kadrowania i typowa wysokość na kursie.
 */
/**
 * Gdzie stoi widz: na Centreline, przy ścianie.
 *
 * Kamera swobodna startuje na tej osi, a solowy flyer domyślnie zwraca się
 * w ten punkt (właściciel: „na dzień dobry zawsze zwrócony w stronę
 * obserwującego"). Obie rzeczy mają patrzeć na siebie, więc liczą to z jednego
 * miejsca — inaczej przesunięcie linii rozjechałoby kamerę z flyerem.
 */
export const AUDIENCE_AT = Object.freeze({
  x: Math.cos(COMPETITION.centrelineAngle) * CHAMBER.radius,
  z: Math.sin(COMPETITION.centrelineAngle) * CHAMBER.radius,
});

/**
 * Gdzie stoi oko sędziego (i kamera sędziowska) — liczone z REGUŁY, nie z oka.
 *
 * 6.5.2.3.1: „The Judges must be positioned with the Judge's eye level with the
 * Ring and the outer rim (but no view beyond the outer rim) of the far Ring
 * visible through the five (5) cm hole of the near Ring."
 *
 * To jest warunek geometryczny, więc ma dokładnie jedno rozwiązanie. Stożek
 * widzenia przechodzi przez otwór bliższego Ringu: oko w odległości `d` za
 * ścianą widzi na ścianie przeciwnej (czyli `d + 2R` od oka) krąg o promieniu
 *
 *     r_widoczny = r_otworu · (d + 2R) / d
 *
 * Reguła każe zrównać go z promieniem ZEWNĘTRZNYM dalszego Ringu, stąd
 *
 *     d = r_otworu · 2R / (r_zewn − r_otworu)
 *
 * Wcześniej stało tu `CHAMBER.radius * 2.6` — liczba dobrana na oko, przez
 * którą kamera stała 1,6 m za daleko i widziała przez otwór więcej, niż wolno
 * sędziemu. Teraz zmiana średnicy Ringu albo komory sama przestawia kamerę
 * tam, gdzie każe przepis.
 */
export const JUDGE_EYE_RADIUS = (() => {
  const hole = COMPETITION.ring.hole / 2;
  const outer = COMPETITION.ring.outerDiameter / 2;
  return CHAMBER.radius + (hole * (2 * CHAMBER.radius)) / (outer - hole);
})();

/**
 * Pionowe pole widzenia kamery sędziowskiej — też z reguły, nie z oka.
 *
 * 4.2.7.2: „Video recording must allow the Judges to clearly view the cable
 * floor up to at least three (3) metres (or to the top of the transparent
 * wall, whichever is greater) above the Ring."
 *
 * Czyli kadr ma obejmować pion od siatki do `Ring + 3 m` (u nas szyba kończy
 * się dokładnie na 5 m, więc oba warianty dają to samo). Oko stoi na wysokości
 * Ringu i patrzy poziomo, a pole widzenia jest symetryczne względem osi, więc
 * wiąże je połowa WIĘKSZA — te 3 m w górę; 3 m w dół sięga metr pod siatkę,
 * czyli z zapasem.
 *
 * Odległość odniesienia to oś komory, bo tam lata flyer. Przy bliższej ścianie
 * żadne rozsądne pole widzenia tego nie obejmie — pełny pion tuż przy szybie
 * wymagałby rybiego oka, a reguła mówi o oglądaniu LOTU, nie ściany.
 *
 * Domyślne 50° dawało kadr od 0,18 m do 3,82 m: bez siatki i bez trzech metrów
 * nad Ringiem, czyli wprost wbrew 4.2.7.2.
 */
export const JUDGE_FOV_DEG = (() => {
  const headroom = Math.max(3, CHAMBER.height - COMPETITION.ring.height);
  return (Math.atan(headroom / JUDGE_EYE_RADIUS) * 360) / Math.PI;
})();

export const FLIGHT_ALTITUDE = 1.5;

/** Wzrost postaci — potrzebny, żeby proporcja człowiek:komora się zgadzała. */
export const FLYER_HEIGHT = 1.8;

/**
 * Najdalszy zasięg sylwetki od bioder, osobno w poziomie i w dół — zmierzone
 * na katalogu pozycji, z zapasem na ostatniej cyfrze.
 *
 * Poziomo najdalej sięga back-forward (stopa, 1,117 m), w dół head-up-stand
 * (stopa, 1,023 m). Obie to pozycje z prostymi nogami: szkice pozycji
 * statycznych IBA L1 z 2026-09-25. Przedtem, gdy katalog miał same neutralne
 * pozycje ze zgiętymi kolanami, było to back-neutral (1,039 m) i head-down
 * (0,787 m), a stałe wynosiły 1,04 i 0,79. Prosta noga sięga od bioder dalej
 * niż zgięta i żadna poza ze zgiętymi kolanami tego nie zmieni.
 * Rozdzielenie osi ma znaczenie: wspólna kula o promieniu najdalszego punktu
 * odbierała pozycjom pionowym 36 cm przy szybie, mimo że nogi idą tam w dół,
 * a nie na boki.
 *
 * To są wartości ZACHOWAWCZE, używane wtedy, gdy pozycja nie jest znana.
 * Mając pozę, `poseExtent` daje dokładny zasięg tej jednej sylwetki i pozwala
 * podlecieć bliżej. Weryfikator sprawdza, czy katalog nadal się w tych liczbach
 * mieści.
 */
export const FLYER_REACH_H = 1.12;
export const FLYER_REACH_DOWN = 1.03;

/**
 * Dokąd w górę wolno lecieć.
 *
 * Nie wynika z `CHAMBER.height`, bo góra komory NIE jest ścianą — realny tunel
 * ma ~12 m, a nasze 5 m to decyzja rysunkowa (patrz wyżej). Nad rysowaną rurą
 * nie ma w co uderzyć, więc sufit lotu jest osobną liczbą. Skutek uboczny:
 * w pozycjach pionowych stopy mogą minąć rysowany górny pierścień. Jeśli to
 * zacznie przeszkadzać wizualnie, podnosi się rysowaną wysokość, a nie ten limit.
 */
export const FLIGHT_CEILING = 4.5;

/** Domyślne miejsce flyera: oś tunelu na wysokości lotu. */
export const FLIGHT_ORIGIN = Object.freeze({ x: 0, y: FLIGHT_ALTITUDE, z: 0 });

/**
 * Where a film of a flight is taken to have been shot from: the audience's side, on the Centreline, `distance`
 * from the axis (two metres back from the glass). The film itself does not say; the draft Track from a film
 * (`tools/pose-from-video/path.mjs`) is laid out for this camera, and the "Wideo" tab looks at the avatar from
 * the same side, so both halves of the scene move alike. Not the door: its frame would stand in the picture.
 */
export const FILM_CAMERA = Object.freeze({ angle: COMPETITION.centrelineAngle, distance: 4.2 });

/**
 * Hala wokół komory (sceneria „Tunel”, spec 2026-10-07, D9) — generyczna, bez odwzorowania
 * konkretnego tunelu. Ośmiokąt: apotema 12,9 m stoi za kamerą Swobodną (10 m). Sufit nad kamerą
 * Góra (7,2 m). Balustrada widzów z pierwszej makiety usunięta (właściciel 2026-10-08).
 */
export const HALL = {
  sides: 8,
  radius: 14,
  height: 9,
  panelY: 6,
  panelW: 2.4,
  panelH: 0.5,
  entry: { depth: 2.2, width: 2.4 },
  /** Górna część tunelu nad szybą: od pierścienia komory rozszerza się do sufitu (dyfuzor). */
  shaft: { topRadius: 3.2 },
  /**
   * Promień wewnętrznej części podłogi, która łapie cienie: cień górnego pierścienia sięga ~5,5 m
   * od osi (`shadow-camera` ±6 m w TunnelScenery), a PCF liczony na całej podłodze (cały ekran)
   * kosztował programowy WebGL w e2e sekundy na klatkę.
   */
  shadowFloor: 6,
};
