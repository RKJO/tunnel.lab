import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Line, Html } from '@react-three/drei';
import { clipCurve } from '../anim/clip.js';

/**
 * Powyżej tylu waypointów numery przy kropkach w scenie znikają.
 *
 * Wzorce wstawiają kilkadziesiąt punktów jednym kliknięciem („Krąg"), a numery
 * zaczynają wtedy na siebie nachodzić — to czytelny chaos, nie pomoc. Próg
 * mieszkał wcześniej w `ui/trackTimeline.js` jako `DENSE_THRESHOLD`, wspólny
 * z paskiem czasu. Pasek nie ma już trybu gęstego (przewija się w bok), więc
 * próg został tylko tutaj i nazywa się tym, czym jest.
 */
const MAX_LABELS = 20;

/**
 * Tor lotu w scenie: narysowana linia, kropki na waypointach i uchwyty do
 * przesuwania zaznaczonego waypointu.
 *
 * Rysowana krzywa to DOKŁADNIE ta, którą liczy `clipCurve` — nie ma drugiej
 * interpretacji toru, więc linia i ruch nie mogą się rozjechać.
 *
 * Dwa uchwyty, bo jeden nie wystarczy: mysz ma dwa stopnie swobody, a pozycja
 * trzy. Kula rzuca kursor na PŁASZCZYZNĘ POZIOMĄ na wysokości waypointu (przód-tył,
 * boki i każdy ukos naraz), a słupek nad nią zmienia samą wysokość. To ten sam
 * schemat co uchwyty pozowania w `PoseHandles.jsx`, tyle że na płaszczyźnie
 * zamiast na sferze.
 */

/** Ile odcinków na jedno przęsło między waypointami — tyle wystarcza, by nie było kantów. */
const SEGMENTS_PER_SPAN = 24;

/** Wysokość słupka wysokości nad waypointem. */
const LIFT = 0.45;

const UP = new THREE.Vector3(0, 1, 0);

export function FlightPath({
  clip,
  selected = 0,
  editable = true,
  lineColor = '#F5C518',
  showLabels = true,
  onSelect,
  onMove,
  onGestureStart,
  onGestureEnd,
  handles = true,
  onLinePick = null,
}) {
  const controls = useThree((s) => s.controls);
  const camera = useThree((s) => s.camera);
  const [held, setHeld] = useState(null);
  const drag = useRef(null);

  const scratch = useMemo(
    () => ({ plane: new THREE.Plane(), point: new THREE.Vector3(), normal: new THREE.Vector3() }),
    []
  );

  const points = useMemo(() => {
    const curve = clipCurve(clip);
    // Sekwencja D4W ma setki waypointów — 24 odcinki na przęsło dawałyby dziesiątki
    // tysięcy wierzchołków linii bez widocznej różnicy (A2, C2).
    return curve ? curve.getPoints(Math.min((clip.waypoints.length - 1) * SEGMENTS_PER_SPAN, 2000)) : null;
  }, [clip]);

  const waypoint = clip.waypoints[selected] ?? clip.waypoints[0];
  const at = waypoint.at;

  const begin = (e, mode) => {
    e.stopPropagation();
    e.target.setPointerCapture(e.pointerId);
    // Bez tego przeciąganie waypointu obraca też kamerę.
    if (controls) controls.enabled = false;
    // Uchwyt trzymamy w miejscu złapania, nie w środku kuli — inaczej waypoint
    // skacze o promień uchwytu przy pierwszym drgnięciu myszy.
    drag.current = {
      mode,
      dx: e.point.x - at.x,
      dy: e.point.y - at.y,
      dz: e.point.z - at.z,
    };
    // Całe przeciągnięcie to jeden krok cofnięcia — `onMove` leci przy każdym
    // ruchu myszy, więc bez tej granicy historia utonęłaby w klatkach.
    onGestureStart?.();
    setHeld(mode);
  };

  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();

    if (d.mode === 'plane') {
      scratch.plane.set(UP, -at.y);
      if (!e.ray.intersectPlane(scratch.plane, scratch.point)) return;
      onMove(selected, { x: scratch.point.x - d.dx, y: at.y, z: scratch.point.z - d.dz });
      return;
    }

    // Wysokość: płaszczyzna pionowa przez waypoint, zwrócona do kamery. Pionowa
    // prosta rzutowana na ekran jest wtedy najdłuższa, czyli ruch myszy przekłada
    // się na wysokość najdokładniej.
    scratch.normal.set(camera.position.x - at.x, 0, camera.position.z - at.z);
    if (scratch.normal.lengthSq() < 1e-6) return; // kamera dokładnie nad waypointem
    scratch.plane.setFromNormalAndCoplanarPoint(
      scratch.normal.normalize(),
      scratch.point.set(at.x, at.y, at.z)
    );
    if (!e.ray.intersectPlane(scratch.plane, scratch.point)) return;
    onMove(selected, { x: at.x, y: scratch.point.y - d.dy, z: at.z });
  };

  /*
   * Odmontowanie w trakcie przeciągania (wyłączony tor, tryb bez edycji) nie
   * wywoła `end`, a otwarty gest w historii sklejałby każdą następną edycję
   * w jeden krok Ctrl+Z. To samo zabezpieczenie ma `PoseHandles`.
   */
  useEffect(() => () => onGestureEnd?.(), [onGestureEnd]);

  const end = (e) => {
    if (!drag.current) return;
    e.target.releasePointerCapture?.(e.pointerId);
    drag.current = null;
    setHeld(null);
    onGestureEnd?.();
    if (controls) controls.enabled = true;
  };

  return (
    <group>
      {points && <Line points={points} color={lineColor} lineWidth={2} transparent opacity={0.75} />}

      {/*
        Widok Sekwencji: klik w tor przewija czas w to miejsce (C1). Osobna,
        niewidzialna gruba linia, bo raycast Line2 trafia w szerokość w pikselach —
        przy widocznych 2 px palcem nie da się w tor trafić. Tylko tutaj, nie
        globalny próg raycastera: ten łapałby kliki obok toru także w edycji Figury.
      */}
      {points && onLinePick && (
        <Line
          points={points}
          lineWidth={18}
          transparent
          opacity={0}
          depthWrite={false}
          onClick={(e) => {
            if (e.delta > 2) return; // obrót kamery przeciągnięciem to nie klik
            e.stopPropagation();
            onLinePick(e.point);
          }}
        />
      )}

      {/*
        Numer nad kropką — instruktor klika w konkretny waypoint na scenie i widzi
        ten sam numer co na pasku toru na dole ekranu (`TrackTimeline`), jedno
        wspólne `selected`/`onSelect` steruje podświetleniem w obu miejscach.
        Chowa się przy gęstych torach (wzorce) — więcej niż `MAX_LABELS`
        numerów w scenie byłoby czytelnym chaosem, nie pomocą. Numery ma tylko flyer aktywny (`showLabels`) —
        w formacji cztery komplety numerów nachodziłyby na siebie.
        Widok Sekwencji rysuje samą linię — ~1300 uchwytów D4W i tak nie da się tam
        edytować (spec, Player pkt 7).
      */}
      {handles && clip.waypoints.map((k, i) => (
        <group key={i} position={[k.at.x, k.at.y, k.at.z]}>
          <mesh
            renderOrder={10}
            onPointerDown={(e) => {
              if (!editable) return;
              if (i !== selected) {
                e.stopPropagation();
                onSelect?.(i);
                return;
              }
              begin(e, 'plane');
            }}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
          >
            <sphereGeometry args={[i === selected ? 0.08 : 0.05, 16, 12]} />
            <meshBasicMaterial
              color={held === 'plane' && i === selected ? '#F5C518' : '#EF3B24'}
              transparent
              opacity={i === selected ? 0.95 : 0.5}
              depthTest={false}
            />
          </mesh>
          {showLabels && clip.waypoints.length <= MAX_LABELS && (
            <Html center distanceFactor={10} style={{ pointerEvents: 'none' }}>
              <span
                style={{
                  display: 'block',
                  fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                  fontSize: 10,
                  fontWeight: 700,
                  color: i === selected ? '#0a0908' : '#f3ece3',
                  background: i === selected ? '#EF3B24' : 'transparent',
                  padding: i === selected ? '1px 4px' : 0,
                  borderRadius: 4,
                  whiteSpace: 'nowrap',
                }}
              >
                {i + 1}
              </span>
            </Html>
          )}
        </group>
      ))}

      {editable && (
        <group position={[at.x, at.y, at.z]}>
          <Line
            points={[
              [0, 0, 0],
              [0, LIFT, 0],
            ]}
            color="#F5C518"
            lineWidth={1.5}
            transparent
            opacity={0.5}
          />
          <mesh
            position={[0, LIFT, 0]}
            renderOrder={10}
            onPointerDown={(e) => begin(e, 'vertical')}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
          >
            <sphereGeometry args={[0.055, 14, 12]} />
            <meshBasicMaterial
              color={held === 'vertical' ? '#F5C518' : '#EF3B24'}
              transparent
              opacity={0.9}
              depthTest={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}
