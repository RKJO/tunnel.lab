import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { buildRig } from "./rig.js";
import { aimJoint, chainFor } from "./aim.js";
import { JOINTS } from "../poses/joints.js";
import { handleBones, handlesOf } from "./handles.js";
import { modelSegments } from "./retarget.js";

/**
 * Chwytanie kończyny w scenie.
 *
 * Przeciąganie rzutuje promień myszy na sferę o środku w stawie i promieniu
 * równym długości kończyny, a wynikowy kierunek idzie do solvera (aim.js),
 * który zwraca KĄTY. Te same kąty pokazują suwaki — nie ma dwóch równoległych
 * dróg sterowania pozą.
 *
 * ## Model odpowiada za geometrię, rig za kąty
 *
 * Uchwyty siadają na PRAWDZIWYCH kościach modelu. Wcześniej brały pozycje z rigu
 * referencyjnego (`segments.js`: przedramię 0,26 m, udo 0,44 m), a model ma
 * własne proporcje — tors o 6,8 cm krótszy, podudzie o 3,1 cm dłuższe. Błędy
 * kumulują się w dół łańcucha, więc uchwyt stopy stał 12-13 cm od stopy, czyli
 * o dwie i pół swojej średnicy.
 *
 * Z modelu bierzemy więc trzy rzeczy: gdzie stoi uchwyt, gdzie jest środek sfery
 * przeciągania i jak długa jest kończyna. Rig zostaje źródłem prawdy o kątach
 * i obrotach — bo to on definiuje, co znaczy „łokieć 90 stopni".
 *
 * Dopóki model się ładuje, wszystko wraca na rig — czyli dokładnie na protezę,
 * która jest wtedy na ekranie.
 */

const JOINT_BY_NAME = Object.fromEntries(JOINTS.map((j) => [j.name, j]));

export function PoseHandles({
  pose,
  // Partia rozwinięta w kroku „Pozycja ciała" — tylko jej uchwyty stoją w scenie.
  part,
  bones = null,
  onAim,
  onGestureStart,
  onGestureEnd,
  // Uchwyty jadą za flyerem po torze — inaczej po przesunięciu waypointu
  // stałyby w osi tunelu, czyli obok postaci, którą mają pozować. Pozycja
  // i obrót idą z tej samej próbki co model, więc siedzą w jednym układzie.
  sample,
}) {
  const group = useRef();
  const meshes = useRef({});
  const controls = useThree((s) => s.controls);
  const [held, setHeld] = useState(null);
  const [hovered, setHovered] = useState(null);

  const rig = useMemo(
    () => buildRig(pose, { applyBodyOrientation: false }),
    [pose],
  );

  const { found: handleBone, missing } = useMemo(
    () => handleBones(bones),
    [bones],
  );
  const segments = useMemo(
    () => (bones ? modelSegments(bones) : null),
    [bones],
  );
  const shown = useMemo(() => handlesOf(part), [part]);

  // Mesh-e sceny nie są w DOM, więc e2e czyta stąd, które uchwyty naprawdę stoją: lista celowanych
  // stawów na płótnie, bez atrybutu = żadnych uchwytów.
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    canvas.dataset.handles = shown.map(([aim]) => aim).join(" ");
    return () => delete canvas.dataset.handles;
  }, [canvas, shown]);

  // Nietrafiona kość nie może być cichym powrotem do rigu — to jest ta sama
  // usterka, którą ten kod naprawia, tyle że niewidoczna.
  useEffect(() => {
    if (!missing.length) return;
    console.error(
      `PoseHandles: model nie ma ${missing.length} kości pod uchwytami, więc te ` +
        `uchwyty stoją na rigu referencyjnym zamiast na modelu: ${missing.join(", ")}`,
    );
  }, [missing]);

  // Odmontowanie w trakcie przeciągania (wyłączony panel uchwytów, włączony
  // przelot) nie wywoła `end`, więc gest zostałby otwarty na zawsze i każda
  // późniejsza edycja skleiłaby się z nim w jeden krok cofnięcia.
  useEffect(() => () => onGestureEnd?.(), [onGestureEnd]);

  const drag = useRef(null);
  const scratch = useMemo(
    () => ({
      center: new THREE.Vector3(),
      point: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      oc: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      p: new THREE.Quaternion(),
      inv: new THREE.Matrix4(),
    }),
    [],
  );

  // Uchwyty jadą za kośćmi co klatkę: model rusza się z wiatrem i z pozą, a
  // kropka ma zostać na stawie. `getWorldPosition` sam odświeża macierze
  // przodków, więc nie ma klatki opóźnienia.
  useFrame(() => {
    if (!group.current) return;

    const flight = sample();
    group.current.position.set(flight.at.x, flight.at.y, flight.at.z);
    group.current.quaternion.copy(flight.orientation);

    group.current.updateWorldMatrix(true, false);
    scratch.inv.copy(group.current.matrixWorld).invert();

    for (const [aim, tip] of shown) {
      const mesh = meshes.current[aim];
      if (!mesh) continue;

      const bone = handleBone[tip];
      if (bone)
        mesh.position
          .copy(bone.getWorldPosition(scratch.point))
          .applyMatrix4(scratch.inv);
      else mesh.position.copy(rig.position[tip]);
    }
  });

  const begin = (e, aim, tip) => {
    const joint = JOINT_BY_NAME[aim];
    // Łańcuch kończy się tam, gdzie siedzi uchwyt — inaczej solver celowałby
    // innym punktem niż ten, który trzymasz.
    const chain = modelChain(chainFor(aim, tip), segments);
    if (!joint || !chain) return;

    e.stopPropagation();
    e.target.setPointerCapture(e.pointerId);
    // Bez tego przeciąganie kończyny obraca też kamerę.
    if (controls) controls.enabled = false;

    drag.current = {
      aim,
      joint,
      chain,
      jointBone: handleBone[aim] ?? null,
      radius: limbLength(handleBone, rig, aim, tip),
    };
    // Całe przeciągnięcie ma być jednym krokiem cofnięcia — `onAim` leci przy
    // każdym ruchu myszy, więc bez tej granicy historia utonęłaby w klatkach.
    onGestureStart?.();
    setHeld(aim);
  };

  const move = (e) => {
    const d = drag.current;
    if (!d || !group.current) return;
    e.stopPropagation();

    group.current.updateMatrixWorld();
    if (d.jointBone) d.jointBone.getWorldPosition(scratch.center);
    else
      scratch.center
        .copy(rig.position[d.aim])
        .applyMatrix4(group.current.matrixWorld);

    hitSphere(e.ray, scratch.center, d.radius, scratch.point, scratch);

    // Kierunek: świat -> układ postaci -> układ rodzica stawu.
    scratch.dir.subVectors(scratch.point, scratch.center).normalize();
    group.current.getWorldQuaternion(scratch.q);
    scratch.dir.applyQuaternion(scratch.q.invert());
    const parent = d.joint.parent ?? "root";
    scratch.dir.applyQuaternion(
      scratch.p.copy(rig.quaternion[parent]).invert(),
    );

    const groupName = d.joint.group;
    const side = d.joint.side;
    const angles = aimJoint({
      group: groupName,
      angles: currentAngles(pose, groupName, side),
      jointName: d.aim,
      chain: d.chain,
      target: scratch.dir,
    });

    // Strona idzie zawsze: w trybie "razem" zmiana liczy się od chwyconej ręki,
    // a druga dostaje tę samą zmianę, a nie jej kąty.
    onAim(groupName, side ?? null, angles);
  };

  const end = (e) => {
    if (!drag.current) return;
    e.target.releasePointerCapture?.(e.pointerId);
    drag.current = null;
    setHeld(null);
    onGestureEnd?.();
    if (controls) controls.enabled = true;
  };

  return (
    <group ref={group}>
      {shown.map(([aim, tip]) => {
        const active = held === aim;
        const lit = active || hovered === aim;
        return (
          <mesh
            key={aim}
            ref={(m) => {
              if (m) meshes.current[aim] = m;
              else delete meshes.current[aim];
            }}
            // Pozycja startowa na pierwszą klatkę; dalej prowadzi ją useFrame.
            position={rig.position[tip]}
            renderOrder={10}
            onPointerDown={(e) => begin(e, aim, tip)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHovered(aim);
            }}
            onPointerOut={() => setHovered((h) => (h === aim ? null : h))}
          >
            <sphereGeometry args={[lit ? 0.062 : 0.05, 14, 12]} />
            <meshBasicMaterial
              color={active ? "#F5C518" : "#EF3B24"}
              transparent
              opacity={lit ? 0.95 : 0.42}
              depthTest={false}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * Łańcuch policzony na geometrii modelu zamiast rigu referencyjnego.
 *
 * Solver ma celować TYM, co trzymasz — a trzymasz kończynę modelu. Tam, gdzie
 * rig i model mają tę samą geometrię, podmiana nie zmienia nic (zmierzone:
 * 0,00 st. na barku, łokciu, biodrze i kolanie). Tam, gdzie się różnią, prostuje
 * rozjazd: dłoń 90 st., stopa 12,6 st., głowa 4-8 st. Te trzy to stawy końcowe,
 * którym `retarget` zostawia obrót spoczynkowy modelu, bo `PRIMARY_CHILD` nie
 * zna końcówek — czyli dłoń modelu nigdy nie szła za uchwytem nadgarstka.
 */
function modelChain(chain, segments) {
  if (!chain || !segments) return chain;
  return chain.map((link) =>
    segments[link.from] ? { ...link, offset: segments[link.from] } : link,
  );
}

/** Promień sfery przeciągania: długość kończyny WIDOCZNEJ na ekranie. */
function limbLength(handleBone, rig, aim, tip) {
  const from = handleBone[aim];
  const to = handleBone[tip];
  if (from && to) {
    return from
      .getWorldPosition(new THREE.Vector3())
      .distanceTo(to.getWorldPosition(new THREE.Vector3()));
  }
  return rig.position[tip].distanceTo(rig.position[aim]);
}

/**
 * Punkt na sferze wskazany promieniem myszy. Gdy promień mija sferę — a mija
 * zawsze, gdy celujesz poza zasięg kończyny — bierzemy punkt najbliższy, czyli
 * kończyna wyciąga się maksymalnie w stronę kursora zamiast przestać reagować.
 */
function hitSphere(ray, center, radius, out, scratch) {
  scratch.oc.subVectors(ray.origin, center);
  const b = scratch.oc.dot(ray.direction);
  const c = scratch.oc.lengthSq() - radius * radius;
  const disc = b * b - c;

  if (disc >= 0) {
    const root = Math.sqrt(disc);
    const t = -b - root >= 0 ? -b - root : -b + root;
    if (t >= 0) return ray.at(t, out);
  }

  ray.at(Math.max(-b, 0), out);
  return out.sub(center).normalize().multiplyScalar(radius).add(center);
}

/** Bieżące kąty grupy widziane przez daną stronę ciała. */
function currentAngles(pose, group, side) {
  return {
    ...(pose.joints?.[group] ?? {}),
    ...(side ? (pose.joints?.[side]?.[group] ?? {}) : {}),
  };
}
