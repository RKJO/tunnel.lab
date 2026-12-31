import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { COMPETITION, DOOR, FILM_CAMERA, FLIGHT_ALTITUDE, JUDGE_EYE_RADIUS, JUDGE_FOV_DEG } from './dimensions.js';
import { fit, inColumn, reach, ROOMS, TARGET_ROOM } from './cameraRoom.js';
import { fovFor } from './filmEye.js';
import { t } from '../i18n.js';

/**
 * Kamera: swobodna orbita plus kanoniczne ujęcia.
 *
 * Presety są po to, żeby dało się porównywać pozycje między sobą — na
 * briefingu "ten sam widok, inna pozycja" jest ważniejsze niż ładny kąt.
 */
/**
 * W co celuje kamera: ŚRODEK KOMORY, nie wysokość lotu.
 *
 * Cel na 1,5 m wypychał komorę (rysowaną 0..5 m) w górną połowę kadru, a pod
 * podłogą zostawało półtora metra pustki — właściciel: „tunel powinien być
 * w środku ekranu". Pionowe pole widzenia nie zależy od proporcji okna, więc
 * jeden cel centruje komorę tak samo na szerokim desktopie, jak na telefonie.
 *
 * `FLIGHT_ALTITUDE` zostaje tym, czym było: wysokością, na której LATA flyer,
 * i punktem, do którego wraca śledzenie. To dwie różne rzeczy i wcześniej
 * dzieliły jedną liczbę.
 *
 * Nie połowa wysokości komory, tylko niżej: bryłę kadru zamyka od dołu PODŁOGA
 * (siatka, elipsa wychodząca w stronę widza), a od góry szyba, która i tak
 * blednie. Cel dokładnie w połowie ucinał siatkę przy dolnej krawędzi.
 */
const FRAME_HEIGHT = 2.2;
const TARGET = new THREE.Vector3(0, FRAME_HEIGHT, 0);

/** Bufor na przesunięcie kadru; useFrame nie ma alokować co klatkę. */
const step = new THREE.Vector3();
const away = new THREE.Vector3();
/** Bufor na kamerę filmu (`eye`). */
const filmed = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 0, aspect: 1 };
// Tak daleko przed kamerą filmu leży cel orbity: mniej więcej tam, gdzie flyer, żeby po puszczeniu kamery obracać wokół niego.
const FILM_REACH = 3;

/**
 * Jak daleko wolno odjechać kamerą.
 *
 * Liczone ze ŚREDNICY, nie z wysokości. Wcześniej było `CHAMBER.height * 1.4`
 * i po skróceniu modelowanej komory z 12 m do 5 m limit spadł z 16,8 m na 7 m —
 * czyli wysokość, która jest teraz decyzją rysunkową, po cichu ograniczała
 * kamerę. Średnica jest realna i się nie zmienia, więc jest lepszym odniesieniem.
 *
 * 20 m to dystans, z którego komora jest już małym obiektem w kadrze. Limit
 * w ogóle istnieje po to, żeby jeden zamaszysty scroll nie zgubił sceny.
 */
const MAX_DISTANCE = 20;
const MIN_DISTANCE = 1.2;

/**
 * Pole widzenia ujęć swobodnych. Ujęcia sędziowskie mają własne, liczone
 * z reguły 4.2.7.2 (`JUDGE_FOV_DEG`) — muszą pokazać pion od siatki do trzech
 * metrów nad Ringiem, a przy 50° kadr urywał się na 3,8 m.
 */
export const DEFAULT_FOV = 50;

/** Ile nad podłogą musi zostać kamera. Zero migotałoby na krawędzi. */
const FLOOR_CLEARANCE = 0.15;

/** Punkt na obwodzie: kąt, promień, wysokość. */
const at = (angle, radius, y) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];

/**
 * Kadr startowy: widz stoi NA Centreline i patrzy wzdłuż niej (właściciel
 * 2026-09-23). To ta sama oś, z której ogląda się przelot z widowni i z której
 * sędzia ocenia przecięcia linii środkowej — więc swobodna kamera zaczyna tam,
 * gdzie i tak najczęściej się wraca, tylko bez blokad ujęcia sędziowskiego.
 *
 * Wcześniej stała w połowie drogi między Centreline a startową Sideline, a
 * jeszcze wcześniej na osi drzwi (45°) — wtedy pierwszą rzeczą w kadrze była
 * rama drzwi, a nie sylwetka. Kąt liczony z danych linii, nie wpisany na
 * sztywno: jak przesuną się linie, przesunie się i widz.
 */
const AUDIENCE_ANGLE = COMPETITION.centrelineAngle;

/*
 * Odległość i wysokość widza w kadrze startowym (uwaga właściciela po QA v2,
 * panel v3: „tunel powinien być oddalony dalej i niżej, żeby mieścił się
 * w ekranie"). Poprzednie 6,9 m / 3,2 m ucinały sufit komory (do 5 m) przy
 * panelu ZWINIĘTYM — scena dzieli okno z paskiem toru pod nią i przy
 * 1280×720 ma tylko ok. 240 px wysokości. Sprawdzone zrzutami Playwrighta
 * przy 1400×900 i 1280×720 (scratchpad, task 1): cała komora, od siatki po
 * górny pierścień, mieści się z zapasem.
 */
export const VIEWS = {
  // Rodzaj żeński — etykieta stoi na listwie obok słowa „Kamera".
  free: { label: t('Swobodna'), position: at(AUDIENCE_ANGLE, 10, 2.0) },
  front: { label: t('Przód'), position: [0, FRAME_HEIGHT, 6.0] },
  side: { label: t('Bok'), position: [6.0, FRAME_HEIGHT, 0] },
  top: { label: t('Góra'), position: [0, 7.2, 0.01] },
};

/*
 * Laboratorium (sesja 9): „Swobodna” stoi na tej samej osi, ale blisko — stojący flyer zajmuje pół okna, nie
 * dziesiątą część. Wąskie pole widzenia zamiast podejścia pod szybę: z 2,3 m przy 50° ręce rosły od perspektywy.
 * Dawny daleki kadr został pod własnym przyciskiem „Cała komora”.
 */
const LAB_VIEW = { position: at(AUDIENCE_ANGLE, 4.2, 1.5), target: [0, 0.98, 0], fov: 30 };

export const LAB_VIEWS = { whole: { label: 'Cała komora', position: VIEWS.free.position } };

/**
 * Ujęcia sędziowskie.
 *
 * Reguła FAI 4.3: obie kamery MUSZĄ stać na wysokości Ringu. To nie jest
 * ozdoba — tylko stamtąd widać to, co sędzia ocenia: czy zawodnik przeciął
 * linię całym ciałem i czy oblatuje Ring, zamiast przez niego przelecieć.
 *
 * Nazwa ujęcia mówi, KTÓRĄ LINIĘ się ocenia, a nie gdzie stoi kamera —
 * poprawione przez właściciela (sędziuje te przeloty).
 *
 * Kamera stoi NA ocenianej linii, patrząc wzdłuż niej. To decyzja właściciela
 * z 2026-09-23, odwracająca ustawienie z 2026-09-17, kiedy stała na
 * płaszczyźnie prostopadłej. Reguła 4.3 wiąże tylko wysokość (Ring), o kącie
 * nie mówi nic — więc to jest wybór sędziego, nie litera przepisu, i dlatego
 * stoi tu jako decyzja, a nie jako uzasadnienie wyprowadzone z reguł.
 *
 * Sensowne dopiero z włączonymi odniesieniami — dlatego wybór takiego ujęcia
 * sam zapala linie (`changeView` w App.jsx).
 */
const JUDGE_HEIGHT = COMPETITION.ring.height;
// Odległość liczy `dimensions.js` z reguły 6.5.2.3.1 — patrz `JUDGE_EYE_RADIUS`.
const JUDGE_DISTANCE = JUDGE_EYE_RADIUS;

export const JUDGE_VIEWS = {
  sideline: {
    label: 'Sideline',
    // Ocenia linię BOCZNĄ i stoi na niej — patrz nagłówek wyżej.
    position: at(COMPETITION.sidelines[0].angle, JUDGE_DISTANCE, JUDGE_HEIGHT),
    target: [0, JUDGE_HEIGHT, 0],
    fov: JUDGE_FOV_DEG,
  },
  centreline: {
    label: 'Centreline',
    // Ocenia linię ŚRODKOWĄ i stoi na niej.
    position: at(COMPETITION.centrelineAngle, JUDGE_DISTANCE, JUDGE_HEIGHT),
    target: [0, JUDGE_HEIGHT, 0],
    fov: JUDGE_FOV_DEG,
  },
};

/**
 * Kadr startowy playera: cały tunel, od siatki po górny pierścień (właściciel 2026-12-30: „widząc cały tunel, a nie
 * tak blisko"; wcześniej widz stał w drzwiach). Ta sama oś co w studiu, Centreline: od strony drzwi rama przedsionka
 * w Strefie i Zawodach przecinała flyera. Oko na 2,8 m patrzy ponad głowami widzów w Zawodach, a jeszcze pod sufitem.
 */
const PLAYER_VIEW = { position: at(AUDIENCE_ANGLE, 9, 2.8), target: [0, FRAME_HEIGHT, 0] };

// Telefon: w wąskim oknie o odległości decyduje szerokość komory, nie jej wysokość.
const PLAYER_PHONE_VIEW = { position: at(AUDIENCE_ANGLE, 11.3, 2.8), target: [0, 2.1, 0] };

/*
 * Zakładka „Wideo" (wariant C): awatar dzieli scenę z filmem, a film pokazuje flyera z bliska. Z 6 m („Bok")
 * na pół szerokości sylwetka była kropką, więc Swobodna staje wtedy z boku, 2,9 m od osi, na wysokości lotu —
 * po tej stronie, z której przyjęto kamerę filmu (`FILM_CAMERA`), żeby Tor z filmu leciał w obu połowach tak samo.
 */
const VIDEO_VIEW = { position: at(FILM_CAMERA.angle, 2.9, FLIGHT_ALTITUDE + 0.5), target: [0, FLIGHT_ALTITUDE, 0] };

// A Track drafted from a film flies through the whole chamber: the same side, far enough to hold it net to ceiling.
const FILM_VIEW = { position: at(FILM_CAMERA.angle, 7.5, 2.6), target: [0, 2.6, 0] };

const ALL_VIEWS = { ...VIEWS, ...LAB_VIEWS, ...JUDGE_VIEWS, lab: LAB_VIEW, player: PLAYER_VIEW, playerPhone: PLAYER_PHONE_VIEW, video: VIDEO_VIEW, film: FILM_VIEW };

/*
 * Sceneria „Przekrój” (właściciel 2026-10-27): Swobodna obejmuje cały tunel, 37 m od dna do góry obiegu.
 * Środek bryły leży 5 m od osi komory w stronę kanału powrotnego (naprzeciw drzwi), płaszczyzna cięcia
 * patrzy na kąt drzwi + 90° (`TunnelSection` w TunnelScenery.jsx, lustro). Kamera lekko z boku, żeby było widać głębię.
 */
const SECTION_TARGET = at(DOOR.angle + Math.PI, 5, 5.3);
const SECTION_EYE = at(DOOR.angle + Math.PI / 2 - 0.3, 50, 4);
const SECTION_VIEW = { position: SECTION_TARGET.map((v, i) => v + SECTION_EYE[i]), target: SECTION_TARGET };
// Z 20 m przekrój się nie mieści; dalej niż 60 m to już tylko kropka.
const SECTION_MAX_DISTANCE = 60;

/*
 * Podjazd do klikniętej części ciała (sesja 10): z tej samej strony, z której patrzysz, i z tym samym polem
 * widzenia, aż w wolnej wysokości sceny zostaje tyle metrów. Część staje pośrodku miejsca obok okienka suwaków.
 */
const FOCUS_SPAN = 1.1;
/** Połowa szerokości okienka suwaków z marginesem (`.sliders`), w pikselach. */
const SLIDERS_HALF = 156;

/**
 * `scenery` = nazwa scenerii, `chosen` = numer wyboru ujęcia (rośnie z każdym kliknięciem, także w to samo ujęcie).
 */
export function CameraRig({ view = 'free', chosen = 0, focus = null, follow = false, sample, scenery = '', section = false, eye = null }) {
  const controls = useRef();
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const goal = useRef(null);

  // Ujęcia sędziowskie celują w wysokość Ringu, nie w wysokość lotu, więc cel
  // jest częścią presetu, a nie stałą.
  const goalTarget = useRef(TARGET.clone());
  const goalFov = useRef(DEFAULT_FOV);
  const placed = useRef(false);
  // Widok sprzed podjazdu: wraca do niego przycisk, nie sam z siebie.
  const before = useRef(null);
  const last = useRef(null);
  // Kadr sprzed Przekroju: tunel w skali 37 m musi mieć własny, a po powrocie lot wygląda jak przedtem.
  const flight = useRef(null);
  const room = section ? null : (ROOMS[scenery] ?? null);
  // Odległość, którą wybrał użytkownik; ściana ją skraca, a gdy kamera od niej odjedzie, wraca.
  const wish = useRef({ far: 0, applied: 0 });
  // Kadr sprzed zmiany scenerii: ciasna sala może go obniżyć, a następna sceneria ma dostać ten właściwy.
  const chosenPose = useRef(null);
  const held = useRef(null);
  const roof = useRef(4.3);

  useEffect(() => {
    if (!focus) before.current = null;
    else chosenPose.current = null;
    if (!controls.current || !(focus?.at || before.current)) return;
    // Podjazd w trakcie innego przejazdu: poprzedni widok to ten, do którego kamera jechała.
    before.current ??= {
      position: (goal.current ?? camera.position).clone(),
      target: (goal.current ? goalTarget.current : controls.current.target).clone(),
      fov: goal.current ? goalFov.current : camera.fov,
    };
    const { position, target, fov } = before.current;
    goalFov.current = fov;
    if (!focus.at) {
      goal.current = position;
      goalTarget.current = target;
      before.current = null;
      return;
    }
    const back = camera.position.clone().sub(controls.current.target).normalize();
    const reach = Math.max(MIN_DISTANCE, FOCUS_SPAN / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2)));
    const aside = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    aside.multiplyScalar((SLIDERS_HALF * FOCUS_SPAN) / (gl.domElement.clientHeight * camera.zoom));
    goalTarget.current = new THREE.Vector3(...focus.at).add(aside);
    goal.current = goalTarget.current.clone().addScaledVector(back, reach);
  }, [focus, camera, gl]);

  /*
   * Ujęcie ustawia kamerę, sceneria nie (właściciel 2026-12-30: „przy przełączaniu scenerii nie zmieniamy kamery").
   * Wyjątkiem jest Przekrój: wejście pokazuje cały obieg, wyjście wraca do kadru sprzed wejścia.
   */
  useEffect(() => {
    const was = last.current;
    last.current = { scenery, chosen, section };
    const moved = was && was.scenery !== scenery && was.chosen === chosen;
    if (moved && !section && !was.section) {
      if (goal.current || follow) return;
      const far = wish.current.far || camera.position.distanceTo(controls.current.target);
      chosenPose.current ??= {
        position: away.subVectors(camera.position, controls.current.target).setLength(far).add(controls.current.target).clone(),
        target: controls.current.target.clone(),
      };
      goal.current = chosenPose.current.position.clone();
      goalTarget.current = chosenPose.current.target.clone();
      goalFov.current = camera.fov;
      return;
    }
    chosenPose.current = null;
    if (section && !was?.section && was) {
      flight.current = {
        position: (goal.current ?? camera.position).clone(),
        target: (goal.current ? goalTarget.current : controls.current.target).clone(),
        fov: goal.current ? goalFov.current : camera.fov,
      };
    }
    before.current = null;
    if (moved && was.section && flight.current) {
      goal.current = flight.current.position;
      goalTarget.current = flight.current.target;
      goalFov.current = flight.current.fov;
      flight.current = null;
      return;
    }
    const v = view === 'free' && section ? SECTION_VIEW : (ALL_VIEWS[view] ?? VIEWS.free);
    goal.current = new THREE.Vector3(...v.position);
    goalTarget.current = v.target ? new THREE.Vector3(...v.target) : TARGET.clone();
    goalFov.current = v.fov ?? DEFAULT_FOV;
    // Pierwsze ujęcie bez przejazdu: `Canvas` startuje na Swobodnej, a player ma się otworzyć już w drzwiach.
    if (!placed.current && controls.current) {
      placed.current = true;
      camera.position.copy(goal.current);
      controls.current.target.copy(goalTarget.current);
      camera.fov = goalFov.current;
      camera.updateProjectionMatrix();
    }
    // `follow` tylko odczytany: samo włączenie śledzenia nie ma ustawiać kadru od nowa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, chosen, scenery, section, camera]);

  // Orbita wraca raz, gdy studio przestaje patrzeć przez kamerę filmu. Nie co klatkę: uchwyty ciała, punkty Toru
  // i pierścień obrotu wyłączają ją na czas przeciągania.
  const filming = Boolean(eye);
  useEffect(() => {
    if (!filming && controls.current) controls.current.enabled = true;
  }, [filming]);

  /*
   * Kadr z konsoli przeglądarki (właściciel 2026-10-26: ustawia myszą, skąd widz ma patrzeć na start, a liczby
   * idą do kadru startowego). `tunnelCamera()` wypisuje i zwraca pozycję kamery, cel i pole widzenia;
   * `tunnelCamera({ position, target, fov })` przenosi kamerę tym samym przejazdem co zmiana ujęcia.
   */
  useEffect(() => {
    const r = (v) => Math.round(v * 100) / 100;
    window.tunnelCamera = (set) => {
      if (set) {
        goal.current = new THREE.Vector3(...(set.position ?? camera.position.toArray()));
        if (set.target) goalTarget.current = new THREE.Vector3(...set.target);
        if (set.fov) goalFov.current = set.fov;
      }
      const now = {
        position: camera.position.toArray().map(r),
        target: controls.current.target.toArray().map(r),
        fov: r(camera.fov),
      };
      console.log(JSON.stringify(now));
      return now;
    };
    return () => delete window.tunnelCamera;
  }, [camera]);

  /*
   * Kamera nie wjeżdża pod podłogę. Sam `maxPolarAngle` tego nie załatwia, bo
   * stały kąt znaczy inną wysokość przy innej odległości: cel wisi 1,5 m nad
   * siatką, więc z bliska można zejść nisko, a z 20 m ten sam kąt jest już
   * metry pod podłogą. Liczymy więc dopuszczalny kąt z bieżącej odległości.
   *
   * Priorytet -2, czyli PRZED `OrbitControls` drei (biegnie na -1). Inaczej
   * limit trafiałby o klatkę za późno, a pierwsza klatka szłaby w ogóle bez
   * niego. Stały `maxPolarAngle` w propsach zostaje jako podłoga na tę jedną
   * klatkę, zanim ta pętla pierwszy raz policzy.
   */
  useFrame((_, delta) => {
    if (!controls.current) return;
    const d = camera.position.distanceTo(controls.current.target);
    const cos = Math.min(1, Math.max(-1, (FLOOR_CLEARANCE - controls.current.target.y) / d));
    controls.current.maxPolarAngle = Math.min(Math.acos(cos), Math.PI * 0.92);
    // Tak samo pod sufitem sali. Góra patrzy z wnętrza komory, więc w tym słupie sufitu nie ma.
    // Sufit ma dwie wysokości: na uskoku kamera schodzi płynnie.
    if (room) {
      const y = room.y(camera.position.x, camera.position.z);
      roof.current += (y - roof.current) * (1 - Math.pow(0.001, delta));
    }
    const under = room && !goal.current && !inColumn(camera.position, room) ? roof.current : Infinity;
    controls.current.minPolarAngle = Math.acos(Math.min(1, Math.max(-1, (under - controls.current.target.y) / d)));
  }, -2);

  useFrame((_, delta) => {
    if (!controls.current) return;

    /*
     * Tor z filmu (właściciel 2026-11-10: „jak się zmieni kamera na filmie, to twoja też się powinna zmieniać"):
     * studio patrzy przez kamerę filmu, klatka po klatce, bez przejazdu, bo cięcie w filmie ma być cięciem
     * i tutaj. Orbita myszą jest wtedy wyłączona; inne ujęcie z listwy „Kamera" oddaje ją z powrotem.
     */
    if (eye) {
      controls.current.enabled = false;
      eye(filmed);
      camera.position.copy(filmed.position);
      camera.quaternion.copy(filmed.quaternion);
      camera.fov = fovFor(filmed.fov, filmed.aspect, camera.aspect);
      camera.updateProjectionMatrix();
      controls.current.target.set(0, 0, -FILM_REACH).applyQuaternion(camera.quaternion).add(camera.position);
      goal.current = null;
      return;
    }

    // Wykładnicze dochodzenie — niezależne od klatkażu.
    const t = 1 - Math.pow(0.001, delta);

    if (goal.current) {
      if (room) goal.current.copy(fit(goal.current, goalTarget.current, room));
      // Do Góry i z powrotem cięciem: przejazd prowadziłby przez sufit.
      const cut = room && inColumn(goal.current, room) !== inColumn(camera.position, room);
      camera.position.lerp(goal.current, cut ? 1 : t);
      controls.current.target.lerp(goalTarget.current, cut ? 1 : t);
      // Pole widzenia jedzie razem z kamerą — skok kąta w trakcie przelotu
      // czytałby się jak cięcie montażowe, a to ma być jeden ruch.
      camera.fov += (goalFov.current - camera.fov) * t;
      camera.updateProjectionMatrix();
      controls.current.update();

      // Blisko celu: oddaj sterowanie użytkownikowi, przestań nadpisywać. Także cel — `tunnelCamera` potrafi
      // zmienić sam kierunek patrzenia z tego samego miejsca.
      if (camera.position.distanceTo(goal.current) < 0.02 && controls.current.target.distanceTo(goalTarget.current) < 0.02) {
        camera.fov = goalFov.current;
        camera.updateProjectionMatrix();
        goal.current = null;
      }
      return;
    }

    /*
     * Śledzenie flyera — tylko w widoku swobodnym.
     *
     * Ujęcia sędziowskie zostają nieruchome celowo: reguła FAI 4.3 stawia
     * sędziego WZDŁUŻ płaszczyzny Sideline albo Centreline, więc przecięcie
     * linii jest z tego miejsca albo widoczne, albo nie ma go wcale. Kamera,
     * która jedzie za zawodnikiem, niszczy dokładnie to, co ma oceniać.
     *
     * Kamera i cel przesuwają się o TEN SAM wektor, więc kąt patrzenia
     * i odległość zostają takie, jak je ustawiłeś — jedzie tylko kadr.
     */
    if (!follow || focus?.at || JUDGE_VIEWS[view] || !sample) return;
    const at = sample().at;
    step.set(at.x, at.y, at.z).sub(controls.current.target).multiplyScalar(t);
    controls.current.target.add(step);
    camera.position.add(step);
    controls.current.update();
  });

  /*
   * Kamera nie wychodzi z sali: za ścianą widać było pustkę pod podłogą, nad sufitem i tył ekranu. Zostaje kierunek
   * patrzenia, a odległość skraca się do ściany. Działa po `OrbitControls` (-1) i po przejeździe wyżej
   * (ta sama kolejka, dalszy zapis); dodatni priorytet wyłączyłby samoczynne rysowanie.
   */
  useFrame(() => {
    const c = controls.current;
    if (!c || eye || goal.current) return;
    if (!section && scenery !== 'sky') {
      const { x, y, z } = c.target;
      const k = Math.min(1, TARGET_ROOM.radius / Math.max(Math.hypot(x, z), 1e-6));
      step.set(x * k, Math.min(TARGET_ROOM.y[1], Math.max(TARGET_ROOM.y[0], y)), z * k).sub(c.target);
      if (step.lengthSq() > 1e-8) {
        c.target.add(step);
        camera.position.add(step);
      }
    }
    const far = away.subVectors(camera.position, c.target).length();
    const w = wish.current;
    if (Math.abs(far - w.applied) > 1e-3 || !w.far) w.far = far;
    const near = room ? Math.min(w.far, reach(c.target, away.divideScalar(far), room, inColumn(camera.position, room))) : w.far;
    if (Math.abs(near - far) > 1e-4) {
      camera.position.copy(c.target).addScaledVector(away, near);
      camera.updateMatrixWorld();
    }
    w.applied = near;
  });

  return (
    <OrbitControls
      ref={controls}
      target={TARGET}
      enableDamping
      dampingFactor={0.08}
      minDistance={MIN_DISTANCE}
      // Ruch ręką w czasie przejazdu wygrywa: kamera zostaje tam, gdzie ją ustawiasz. Samo kliknięcie tylko go wstrzymuje.
      onStart={() => {
        chosenPose.current = null;
        if (!goal.current) return;
        held.current = { goal: goal.current, from: camera.position.clone(), target: controls.current.target.clone() };
        goal.current = null;
      }}
      onEnd={() => {
        const h = held.current;
        held.current = null;
        if (h && camera.position.distanceTo(h.from) + controls.current.target.distanceTo(h.target) < 0.01) goal.current ??= h.goal;
      }}
      maxDistance={section ? SECTION_MAX_DISTANCE : MAX_DISTANCE}
      maxPolarAngle={Math.PI * 0.92}
      makeDefault
    />
  );
}
