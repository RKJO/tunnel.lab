import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { CHAMBER, COMPETITION, FLIGHT_ALTITUDE } from './dimensions.js';

/**
 * Kamera: swobodna orbita plus kanoniczne ujęcia.
 *
 * Presety są po to, żeby dało się porównywać pozycje między sobą — na
 * briefingu "ten sam widok, inna pozycja" jest ważniejsze niż ładny kąt.
 */
const TARGET = new THREE.Vector3(0, FLIGHT_ALTITUDE, 0);

/** Bufor na przesunięcie kadru; useFrame nie ma alokować co klatkę. */
const step = new THREE.Vector3();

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

/** Ile nad podłogą musi zostać kamera. Zero migotałoby na krawędzi. */
const FLOOR_CLEARANCE = 0.15;

/** Punkt na obwodzie: kąt, promień, wysokość. */
const at = (angle, radius, y) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];

/**
 * Kadr startowy: widz stoi POMIĘDZY Centreline a startową Sideline i patrzy
 * na tunel — tak, jak ogląda się przelot z widowni. Wcześniej kamera stała
 * dokładnie na osi drzwi (45°), więc pierwszą rzeczą w kadrze była rama drzwi,
 * a nie sylwetka. Kąt liczony z danych linii, nie wpisany na sztywno — jak
 * przesuną się linie, przesunie się i widz.
 */
const AUDIENCE_ANGLE = (COMPETITION.centrelineAngle + COMPETITION.startSidelineAngle) / 2;

export const VIEWS = {
  free: { label: 'Swobodny', position: at(AUDIENCE_ANGLE, 6.2, 2.9) },
  front: { label: 'Przód', position: [0, FLIGHT_ALTITUDE + 0.2, 5.6] },
  side: { label: 'Bok', position: [5.6, FLIGHT_ALTITUDE + 0.2, 0] },
  top: { label: 'Góra', position: [0, 7.2, 0.01] },
};

/**
 * Ujęcia sędziowskie.
 *
 * Reguła FAI 4.3: jedna kamera stoi na Sideline, druga na Centreline, i obie
 * MUSZĄ być na wysokości Ringu. To nie jest ozdoba — tylko z tego miejsca widać
 * to, co sędzia ocenia: czy zawodnik przeciął linię całym ciałem i czy oblatuje
 * Ring, zamiast przez niego przelecieć. Patrzymy wzdłuż płaszczyzny, więc
 * przecięcie jest albo widoczne, albo nie ma go wcale.
 *
 * Sensowne dopiero z włączonymi odniesieniami, stąd osobna mapa.
 */
const JUDGE_HEIGHT = COMPETITION.ring.height;
const JUDGE_DISTANCE = CHAMBER.radius * 2.6;

export const JUDGE_VIEWS = {
  sideline: {
    label: 'Sideline',
    position: at(COMPETITION.sidelines[0].angle, JUDGE_DISTANCE, JUDGE_HEIGHT),
    target: [0, JUDGE_HEIGHT, 0],
  },
  centreline: {
    label: 'Centreline',
    position: at(COMPETITION.centrelineAngle, JUDGE_DISTANCE, JUDGE_HEIGHT),
    target: [0, JUDGE_HEIGHT, 0],
  },
};

const ALL_VIEWS = { ...VIEWS, ...JUDGE_VIEWS };

export function CameraRig({ view = 'free', follow = false, sample }) {
  const controls = useRef();
  const camera = useThree((s) => s.camera);
  const goal = useRef(null);

  // Ujęcia sędziowskie celują w wysokość Ringu, nie w wysokość lotu, więc cel
  // jest częścią presetu, a nie stałą.
  const goalTarget = useRef(TARGET.clone());

  useEffect(() => {
    const v = ALL_VIEWS[view] ?? VIEWS.free;
    goal.current = new THREE.Vector3(...v.position);
    goalTarget.current = v.target ? new THREE.Vector3(...v.target) : TARGET.clone();
  }, [view]);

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
  useFrame(() => {
    if (!controls.current) return;
    const d = camera.position.distanceTo(controls.current.target);
    const cos = Math.min(1, Math.max(-1, (FLOOR_CLEARANCE - controls.current.target.y) / d));
    controls.current.maxPolarAngle = Math.min(Math.acos(cos), Math.PI * 0.92);
  }, -2);

  useFrame((_, delta) => {
    if (!controls.current) return;

    // Wykładnicze dochodzenie — niezależne od klatkażu.
    const t = 1 - Math.pow(0.001, delta);

    if (goal.current) {
      camera.position.lerp(goal.current, t);
      controls.current.target.lerp(goalTarget.current, t);
      controls.current.update();

      // Blisko celu: oddaj sterowanie użytkownikowi, przestań nadpisywać.
      if (camera.position.distanceTo(goal.current) < 0.02) goal.current = null;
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
    if (!follow || JUDGE_VIEWS[view] || !sample) return;
    const at = sample().at;
    step.set(at.x, at.y, at.z).sub(controls.current.target).multiplyScalar(t);
    controls.current.target.add(step);
    camera.position.add(step);
    controls.current.update();
  });

  return (
    <OrbitControls
      ref={controls}
      target={TARGET}
      enableDamping
      dampingFactor={0.08}
      minDistance={1.2}
      maxDistance={MAX_DISTANCE}
      maxPolarAngle={Math.PI * 0.92}
      makeDefault
    />
  );
}
