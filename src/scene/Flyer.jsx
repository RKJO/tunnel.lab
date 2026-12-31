import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { RIM, lightRim } from "./rimLight.js";
import { useGLTF } from "@react-three/drei";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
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
import { SEG } from "./segments.js";
import { DEFAULT_AVATAR, DEFAULT_HELMET, SKY_HELMET_URL, avatarSpec, avatarUrl } from "./avatars.js";

/**
 * Odbicia na flyerze w Tunelu: scena nie ma tam mapy otoczenia, więc lustrzana szybka wychodzi czarna,
 * a kask i czarny kombinezon płaskie. Studio z RoomEnvironment, jedno na renderer, z siłą per materiał
 * (reszta materiałów bez mapy). W Niebie (`sky`) nikt nie dostaje własnej mapy — odbija się wypalone niebo.
 */
const ENV = { visor: 0.7, "helmet-black": 0.3, "helmet-black-plain": 0.3, "helmet-sky-shell": 0.3, suit: 0.15 };
const visorEnv = new WeakMap();
function visorEnvFor(gl) {
  if (!visorEnv.has(gl)) {
    const pmrem = new THREE.PMREMGenerator(gl);
    visorEnv.set(gl, pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
    pmrem.dispose();
  }
  return visorEnv.get(gl);
}

/** Cienie, odbicia i obrys. Materiały są wspólne dla flyerów (cache useGLTF), więc wszyscy przełączają je tak samo. */
function dress(object, gl, sky, rim) {
  object.traverse((o) => {
    o.receiveShadow = !sky; // kask na barki, ręce na tułów; w Niebie cienie są ustawione bez tego
    const strength = ENV[o.material?.name];
    if (!strength) return;
    o.material.envMap = sky ? null : visorEnvFor(gl);
    o.material.envMapIntensity = strength;
    o.material.needsUpdate = true;
  });
  lightRim(object, sky ? RIM.off : rim ? RIM.film : RIM.tunnel);
}

const COOKIE = new Set(["visor", "helmet-black", "helmet-black-plain", "helmet-liner"]);
const SKY_TILT = THREE.MathUtils.degToRad(8); // broda niżej, tak samo jak Cookie (tools/avatars/retouch.py)
/** Skorupa Sky jest dłuższa z tyłu niż Cookie: 1,5 cm niżej i 3 cm do tyłu od jego środka, żeby siedziała na szyi (metry). */
const SKY_OFFSET = new THREE.Vector3(0, -0.015, -0.03);

/** Kask się nie wczytał: zostaje Cookie z pliku awatara, zamiast wyjątku, który zabiera całą scenę. */
class HelmetBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Kask Sky na kości głowy, w miejscu Cookie z pliku awatara. Póki się wczytuje, widać Cookie. */
function SkyHelmet({ model, bones, sky, rim }) {
  const { scene } = useGLTF(SKY_HELMET_URL);
  const gl = useThree((s) => s.gl);
  const helmet = useMemo(() => {
    const helmet = scene.clone();
    helmet.traverse((o) => {
      o.castShadow = true;
      o.frustumCulled = false;
    });
    return helmet;
  }, [scene]);

  useLayoutEffect(() => {
    const cookie = [];
    const box = new THREE.Box3();
    model.traverse((o) => {
      if (!COOKIE.has(o.material?.name)) return;
      cookie.push(o);
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox);
    });
    // Z pozy spoczynkowej (boneInverses), bo kości mogą już stać w pozycji lotu.
    const head = boneOf(bones, "mixamorig:Head");
    const { skeleton } = cookie[0];
    helmet.matrixAutoUpdate = false;
    helmet.matrix
      .makeRotationX(SKY_TILT)
      .scale(_size.setScalar(1 / model.scale.x)) // kask jest w metrach, wnętrze modelu w jego własnej skali
      .setPosition(box.getCenter(_size).addScaledVector(SKY_OFFSET, 1 / model.scale.x))
      .premultiply(skeleton.boneInverses[skeleton.bones.indexOf(head)]);
    for (const o of cookie) o.visible = false;
    head.add(helmet);
    return () => {
      head.remove(helmet);
      for (const o of cookie) o.visible = true;
    };
  }, [model, bones, helmet]);

  useLayoutEffect(() => dress(helmet, gl, sky, rim), [helmet, gl, sky, rim]);
  return null;
}

/**
 * Flyer na modelu z Tripo (zdjęcie → postać 3D) z rigiem w nazewnictwie
 * Mixamo — kombinezon, kask i buty są w teksturze pliku, zob.
 * tools/avatars/tripo_to_app.py, helmet_swap.py i avatars.js.
 *
 * Pozę nakłada `retarget`, który celuje kośćmi w kierunki wyliczone z rekordu
 * pozy, tym samym, który sprawdza weryfikator (rig.js).
 */
// `seed` = indeks flyera: przesuwa fazę drgań, żeby formacja nie falowała
// w idealnym rytmie (desync — windIdle.js). `windClock` = ref czasu playera,
// gdy jest tor: drgania mrożą się na pauzie i zwalniają z tempem; null = brak
// toru, drgania chodzą na zegarze renderu, żeby model w edytorze poz żył.
export function Flyer({
  sample,
  wind = { nawiew: 0, turbulencja: 0 },
  seed = 0,
  avatar = DEFAULT_AVATAR,
  helmet = DEFAULT_HELMET,
  sky = false,
  rim = false,
  windClock = null,
  playFlags = null,
  exporting = null,
  onBones,
  onReady,
}) {
  const { scene } = useGLTF(avatarUrl(avatar));
  const gl = useThree((s) => s.gl);
  // Jedna grupa: pozycja i gotowy kwaternion z próbki toru. Orientacja jest tam
  // składana w całości (obrót w komorze plus ułożenie ciała), bo przejście
  // między pozycjami musi iść po najkrótszym obrocie, a nie po kątach osobno.
  const rig = useRef();

  const { model, bones, hipsOffset } = useMemo(() => {
    // Klon, bo StrictMode montuje dwa razy, a pozowanie mutuje kości.
    const model = cloneSkinned(scene);
    const bones = collectBones(model);

    model.traverse((o) => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      o.castShadow = true;
      o.frustumCulled = false; // pozowanie wychodzi poza bounding box z bindu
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
    // Mniejszy kask dopiero PO pomiarze wzrostu — inaczej niższy HeadTop_End
    // przeskalowałby całą postać w górę. Pozowanie pisze tylko kwaterniony,
    // więc skala kości zostaje.
    boneOf(bones, "mixamorig:Head")?.scale.setScalar(avatarSpec(avatar).headScale);

    // Nasz rig ma biodra w origin. Model ma je na wysokości bioder stojącej
    // postaci, więc trzeba go przesunąć, inaczej flyer wisi za wysoko.
    model.updateMatrixWorld(true);
    const hips = boneOf(bones, ROOT_BONE);
    const hipsOffset = hips
      ? hips.getWorldPosition(new THREE.Vector3()).negate()
      : new THREE.Vector3();

    // Podeszwa na tej samej wysokości co w rigu (SEG): modele mają różne nogi
    // (biodra nad podeszwą 0,94–1,00 m przy 1,8 m, glb-rig-check [4]), więc
    // samo zawieszenie za biodra stawiało jednych nad siatką, a innych w niej.
    // Podeszwa = najniższy punkt siatki w pozie spoczynkowej, jak w rig-checku.
    if (hips) {
      let sole = Infinity;
      model.traverse((o) => {
        if (!o.isMesh) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        sole = Math.min(sole, _box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).min.y);
      });
      if (sole < Infinity) hipsOffset.y = -sole - SEG_HIPS_ABOVE_SOLE; // podeszwa tam, gdzie w rigu
    }

    return { model, bones, hipsOffset };
  }, [scene, avatar]);

  // Klon ma własny szkielet z teksturą kości; siatki i materiały są wspólne (cache useGLTF), więc zwalniamy tylko szkielet.
  useEffect(() => () => model.traverse((o) => o.skeleton?.dispose()), [model]);

  // Layout: pierwsza klatka filmu ma już mieć obrys.
  useLayoutEffect(() => dress(model, gl, sky, rim), [model, gl, sky, rim]);

  // Uchwyty pozowania siadają na prawdziwych kościach, więc muszą dostać TĘ
  // mapę kości — tę samą, którą mutuje retarget. Kopia albo drugi klon
  // pokazywałyby pozę sprzed waypointu.
  useEffect(() => {
    onBones?.(bones);
    return () => onBones?.(null);
  }, [bones, onBones]);

  // Model wczytany i pokazany — Scene trzyma go jako zastępczy na czas
  // ładowania następnego awatara tego flyera. Layout, nie zwykły efekt: ekran
  // wczytywania (Scene) liczy gotowość z tej wiadomości, a flyer z modelem już
  // w cache ma ją wysłać przed następną klatką, żeby ekran nie mignął.
  useLayoutEffect(() => {
    onReady?.(avatar);
  }, [avatar, onReady]);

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
      {helmet === "sky" && avatarSpec(avatar).helmets && (
        <HelmetBoundary>
          <Suspense fallback={null}>
            <SkyHelmet model={model} bones={bones} sky={sky} rim={rim} />
          </Suspense>
        </HelmetBoundary>
      )}
    </group>
  );
}

const _jitter = new THREE.Euler();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
// Biodra rigu nad podeszwą na wyprostowanych nogach (rig.js, glb-rig-check [4]).
const SEG_HIPS_ABOVE_SOLE = SEG.hipDrop + SEG.thigh + SEG.shin + SEG.ankleDrop;
const _wobble = new THREE.Quaternion();

useGLTF.preload(avatarUrl(DEFAULT_AVATAR));
useGLTF.preload(SKY_HELMET_URL);
