import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { windIdle } from "./windIdle.js";
import { inertiaStep, snapInertia } from "../anim/inertia.js";
// SkeletonUtils eksportuje nazwane funkcje, nie obiekt-namespace.
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  applyPoseToBones,
  collectBones,
  boneOf,
  ROOT_BONE,
} from "./retarget.js";
import { FLYER_HEIGHT } from "./dimensions.js";

// `public/` ląduje w korzeniu builda, a ten na produkcji stoi pod `/lab/`.
// Ścieżka wpisana od ukośnika szukałaby modelu w korzeniu domeny, gdzie jest
// strona — `BASE_URL` to `/` w devie i `/lab/` po `APP_BASE=/lab/ npm run build`.
const MODEL_URL = `${import.meta.env.BASE_URL}models/xbot.glb`;

const SUIT_COLOR = "#ded4c8";
const HELMET_COLOR = "#EF3B24";
const VISOR_COLOR = "#15100e";

/**
 * Flyer na modelu z Mixamo (X Bot — atletyczny mannequin, bez twarzy).
 *
 * Pozę nakłada `retarget`, który celuje kośćmi w kierunki wyliczone z rekordu
 * pozy. Ten sam rekord steruje FlyerProxy, więc model i proteza pokazują
 * dokładnie tę samą pozycję.
 *
 * Kask jest dokładany osobno do kości głowy — X Bot go nie ma, a bez niego
 * sylwetka nie czyta się jako flyer.
 */
// `seed` = indeks flyera: przesuwa fazę drgań, żeby formacja nie falowała
// w idealnym rytmie (desync — windIdle.js). `windClock` = ref czasu playera,
// gdy jest tor: drgania mrożą się na pauzie i zwalniają z tempem; null = brak
// toru, drgania chodzą na zegarze renderu, żeby model w edytorze poz żył.
export function Flyer({
  sample,
  wind = { nawiew: 0, turbulencja: 0 },
  seed = 0,
  windClock = null,
  playFlags = null,
  exporting = null,
  onBones,
}) {
  const { scene } = useGLTF(MODEL_URL);
  // Jedna grupa: pozycja i gotowy kwaternion z próbki toru. Orientacja jest tam
  // składana w całości (obrót w komorze plus ułożenie ciała), bo przejście
  // między pozycjami musi iść po najkrótszym obrocie, a nie po kątach osobno.
  const rig = useRef();

  const { model, bones, hipsOffset, helmet } = useMemo(() => {
    // Klon, bo StrictMode montuje dwa razy, a pozowanie mutuje kości.
    const model = cloneSkinned(scene);
    const bones = collectBones(model);

    model.traverse((o) => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      o.castShadow = true;
      o.frustumCulled = false; // pozowanie wychodzi poza bounding box z bindu
      o.material = new THREE.MeshStandardMaterial({
        color: SUIT_COLOR,
        roughness: 0.68,
        metalness: 0.06,
      });
    });

    // Model przychodzi w metrach, ale nie zakładamy tego — normalizujemy do
    // FLYER_HEIGHT, żeby proporcja człowiek:komora była pewna.
    model.updateMatrixWorld(true);
    const top =
      boneOf(bones, "mixamorig:HeadTop_End") ?? boneOf(bones, "mixamorig:Head");
    const bottom =
      boneOf(bones, "mixamorig:LeftToeBase") ??
      boneOf(bones, "mixamorig:LeftFoot");
    const measured =
      top && bottom
        ? top.getWorldPosition(new THREE.Vector3()).y -
          bottom.getWorldPosition(new THREE.Vector3()).y
        : FLYER_HEIGHT;
    const scale = FLYER_HEIGHT / (measured || FLYER_HEIGHT);
    model.scale.setScalar(scale);

    // Nasz rig ma biodra w origin. Model ma je na wysokości bioder stojącej
    // postaci, więc trzeba go przesunąć, inaczej flyer wisi za wysoko.
    model.updateMatrixWorld(true);
    const hips = boneOf(bones, ROOT_BONE);
    const hipsOffset = hips
      ? hips.getWorldPosition(new THREE.Vector3()).negate()
      : new THREE.Vector3();

    // Kask na kości głowy.
    let helmet = null;
    const head = boneOf(bones, "mixamorig:Head");
    if (head) {
      const headScale = 1 / scale; // kość dziedziczy skalę modelu
      helmet = new THREE.Group();
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.115 * headScale, 20, 16),
        new THREE.MeshStandardMaterial({
          color: HELMET_COLOR,
          roughness: 0.34,
          metalness: 0.16,
        }),
      );
      shell.castShadow = true;
      const visor = new THREE.Mesh(
        new THREE.SphereGeometry(0.088 * headScale, 16, 12),
        new THREE.MeshStandardMaterial({
          color: VISOR_COLOR,
          roughness: 0.14,
          metalness: 0.6,
        }),
      );
      // Kości Mixamo mają czaszkę wzdłuż +Y, twarz w +Z.
      shell.position.y = 0.06 * headScale;
      visor.position.set(0, 0.05 * headScale, 0.055 * headScale);
      helmet.add(shell, visor);
      head.add(helmet);
    }

    return { model, bones, hipsOffset, helmet };
  }, [scene]);

  // Uchwyty pozowania siadają na prawdziwych kościach, więc muszą dostać TĘ
  // mapę kości — tę samą, którą mutuje retarget. Kopia albo drugi klon
  // pokazywałyby pozę sprzed waypointu.
  useEffect(() => {
    onBones?.(bones);
    return () => onBones?.(null);
  }, [bones, onBones]);

  // Sprzątanie: klon i kask nie są zarządzane przez cache useGLTF.
  useEffect(
    () => () => {
      helmet?.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      model.traverse((o) => {
        if (o.isMesh || o.isSkinnedMesh) o.material?.dispose();
      });
    },
    [model, helmet],
  );

  // Stan sprężyny bezwładności — poza Reactem, mutowany co klatkę.
  const inertia = useRef({ primed: false });

  // Poza jest przeliczana co klatkę, bo drgania modyfikują kąty stawów. Nie
  // idzie przez stan Reacta — to by znaczyło re-render 60 razy na sekundę.
  useFrame((state, delta) => {
    // Ref, nie stan Reacta — czas playera zmienia się 60×/s bez re-renderów.
    const t = windClock ? windClock.current : state.clock.elapsedTime;
    const flight = sample();
    // Waypoint bez pozycji (np. pozycja odrzucona przy wczytaniu) zostawia ostatni
    // obraz. Wyjątek w `useFrame` zabijałby pętlę renderowania — czarny ekran.
    if (!flight.pose) return;

    // Dwie niezależne warstwy: drgania ("on żyje") i tor lotu ("wykonuje
    // carving"). Drgania domyślnie wyłączone i działają też w locie.
    const { pose: animated, offset: jitter } = windIdle(flight.pose, t, wind, seed);
    applyPoseToBones(bones, animated);

    if (!rig.current) return;
    /*
     * Bezwładność PRZED drganiami: sprężyna działa na tor (masę), a trzepot
     * jest mikroruchem NA ciele — nałożona po drganiach filtrowałaby sam
     * trzepot, który ma z nią współistnieć. Poza odtwarzaniem snap: scrub,
     * stop i pętla mają stawiać flyera dokładnie na pozycji autorskiej,
     * bez gumowania.
     */
    const p = inertia.current;
    // Eksport wideo krokuje czas przy pauzie (D10) — bezwładność ma wtedy działać jak w odtwarzaniu.
    if (wind.bezwladnosc > 0 && (playFlags?.current.playing || exporting?.current)) {
      inertiaStep(p, flight.at, delta, wind.bezwladnosc);
    } else {
      snapInertia(p, flight.at);
    }
    rig.current.position.set(p.x + jitter[0], p.y + jitter[1], p.z + jitter[2]);
    rig.current.quaternion.copy(flight.orientation);

    // Drgania orientacji dokładamy JAKO RÓŻNICĘ, w układzie ciała. Wpisanie
    // ich wprost skasowałoby złożony obrót z próbki toru.
    if (wind.nawiew > 0) {
      const base = flight.pose.body;
      _jitter.set(
        THREE.MathUtils.degToRad(animated.body.pitch - base.pitch),
        THREE.MathUtils.degToRad(animated.body.yaw - base.yaw),
        THREE.MathUtils.degToRad(animated.body.roll - base.roll),
      );
      rig.current.quaternion.multiply(_wobble.setFromEuler(_jitter));
    }
  });

  return (
    <group ref={rig}>
      <group position={hipsOffset}>
        <primitive object={model} />
      </group>
    </group>
  );
}

const _jitter = new THREE.Euler();
const _wobble = new THREE.Quaternion();

useGLTF.preload(MODEL_URL);
