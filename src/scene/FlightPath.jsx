import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Line, Html } from '@react-three/drei';
import { clipCurve, positionAt } from '../anim/clip.js';
import { runsOf } from '../anim/section.js';
import { howOf } from '../ui/waypointPick.js';

/**
 * Powyżej tylu waypointów numery przy kropkach w scenie znikają, poza wybranym i końcami zaznaczonego odcinka.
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
 * Mysz ma dwa stopnie swobody, a pozycja trzy — więc zaznaczony punkt robi tyle, na ile pozwala
 * widok kamery (`dragMode`, patrz `pathDrag.js`): z góry rzuca kursor na PŁASZCZYZNĘ POZIOMĄ na
 * wysokości waypointu (przód-tył, boki i każdy ukos naraz), z przodu i z boku zmienia samą
 * wysokość, w pozostałych ujęciach tylko zaznacza. To ten sam schemat co uchwyty pozowania
 * w `PoseHandles.jsx`, tyle że na płaszczyźnie zamiast na sferze.
 */

/** Ile odcinków na jedno przęsło między waypointami — tyle wystarcza, by nie było kantów. */
const SEGMENTS_PER_SPAN = 24;

const UP = new THREE.Vector3(0, 1, 0);

/** Punkty linii Toru. `null`, gdy nie ma po czym lecieć. */
function lineOf(clip) {
  const curve = clipCurve(clip);
  // Sekwencja D4W ma setki waypointów — 24 odcinki na przęsło dawałyby dziesiątki
  // tysięcy wierzchołków linii bez widocznej różnicy (A2, C2).
  return curve ? curve.getPoints(Math.min((clip.waypoints.length - 1) * SEGMENTS_PER_SPAN, 2000)) : null;
}

export function FlightPath({
  clip,
  selected = 0,
  // Zaznaczone naraz (rosnąco, razem z `selected`); przeciągnięcie jednego rusza wszystkie (`onMove` w `App`).
  picked = [selected],
  // Tor sprzed wygładzenia: cienka linia pod obecną, żeby było widać, co suwak zmienił.
  ghost = null,
  // Rogi wzorcowej linii: `[od, do]` w sekundach (`referenceSnake`).
  turns = null,
  editable = true,
  lineColor = '#F5C518',
  showLabels = true,
  onSelect,
  onMove,
  onGestureStart,
  onGestureEnd,
  handles = true,
  onLinePick = null,
  dragMode = null,
}) {
  const controls = useThree((s) => s.controls);
  const camera = useThree((s) => s.camera);
  const [held, setHeld] = useState(null);
  const drag = useRef(null);

  const scratch = useMemo(
    () => ({ plane: new THREE.Plane(), point: new THREE.Vector3(), normal: new THREE.Vector3() }),
    []
  );

  const points = useMemo(() => lineOf(clip), [clip]);
  const before = useMemo(() => (ghost ? lineOf(ghost) : null), [ghost]);

  const corners = useMemo(
    () => (turns ?? []).map(([from, to]) => Array.from({ length: 17 }, (_, k) => {
      const { x, y, z } = positionAt(clip, from + ((to - from) * k) / 16);
      return new THREE.Vector3(x, y, z);
    })),
    [clip, turns]
  );

  // Zaznaczone odcinki jako kawałki tej samej linii. Pętla ma o jedno przęsło więcej (powrotne).
  const spans = clip.closed ? clip.waypoints.length : clip.waypoints.length - 1;
  const chosen = picked.length > 1 ? runsOf(picked) : [];
  const pointOf = (i) => Math.round((i / spans) * (points.length - 1));
  // W gęstym Torze numery mają tylko wybrany i końce zaznaczonych odcinków — na tle, bo stoją na jasnej linii.
  const dense = clip.waypoints.length > MAX_LABELS;
  const numbered = (i) => !dense || i === selected || chosen.some((run) => run.includes(i));

  const begin = (e, mode, index) => {
    const { at } = clip.waypoints[index];
    e.stopPropagation();
    e.target.setPointerCapture(e.pointerId);
    // Bez tego przeciąganie waypointu obraca też kamerę.
    if (controls) controls.enabled = false;
    // Uchwyt trzymamy w miejscu złapania, nie w środku kuli — inaczej waypoint
    // skacze o promień uchwytu przy pierwszym drgnięciu myszy.
    drag.current = {
      mode,
      index,
      moved: false,
      from: [e.nativeEvent.clientX, e.nativeEvent.clientY],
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
    // Drżenie ręki to jeszcze klik, nie przeciągnięcie (jak na osi czasu).
    if (!d.moved && Math.hypot(e.nativeEvent.clientX - d.from[0], e.nativeEvent.clientY - d.from[1]) < 4) return;
    d.moved = true;
    const { at } = clip.waypoints[d.index];

    if (d.mode === 'plane') {
      scratch.plane.set(UP, -at.y);
      if (!e.ray.intersectPlane(scratch.plane, scratch.point)) return;
      onMove(d.index, { x: scratch.point.x - d.dx, y: at.y, z: scratch.point.z - d.dz });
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
    onMove(d.index, { x: at.x, y: scratch.point.y - d.dy, z: at.z });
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
    const { index, moved } = drag.current;
    drag.current = null;
    setHeld(null);
    onGestureEnd?.();
    if (controls) controls.enabled = true;
    // Sam klik w jeden z zaznaczonych, bez przeciągnięcia, wraca do niego jednego — jak na osi czasu.
    if (!moved && picked.length > 1) onSelect?.(index);
  };

  return (
    <group>
      {before && <Line points={before} color="#f3ece3" lineWidth={1} transparent opacity={0.35} />}
      {points && <Line points={points} color={lineColor} lineWidth={2} transparent opacity={0.75} />}
      {corners.map((corner, i) => (
        <group key={i}>
          <Line points={corner} color="#EF3B24" lineWidth={5} depthTest={false} renderOrder={4} />
          <Html center position={corner[8]} style={{ pointerEvents: 'none' }}>
            <span className="corner">{i + 1}</span>
          </Html>
        </group>
      ))}
      {points &&
        chosen
          .filter(([a, b]) => a < b)
          .map(([a, b]) => (
            // Na wierzchu (`depthTest`), bo leży dokładnie na linii Toru i bez tego obie migotałyby na zmianę.
            <Line key={`${a}-${b}`} points={points.slice(pointOf(a), pointOf(b) + 1)} color="#f3ece3" lineWidth={3.5} transparent opacity={0.9} depthTest={false} renderOrder={5} />
          ))}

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
        ten sam numer co na osi czasu pod sceną (`TrackTimeline`), jedno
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
              e.stopPropagation();
              const how = howOf(e.nativeEvent);
              if (how || !picked.includes(i)) onSelect?.(i, how);
              else if (dragMode) begin(e, dragMode, i);
              else if (picked.length > 1) onSelect?.(i); // ujęcie bez przeciągania: punkt tylko zaznacza
            }}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
          >
            <sphereGeometry args={[i === selected ? 0.08 : picked.includes(i) ? 0.065 : 0.05, 16, 12]} />
            <meshBasicMaterial
              color={held && picked.includes(i) ? '#F5C518' : '#EF3B24'}
              transparent
              opacity={picked.includes(i) ? 0.95 : 0.5}
              depthTest={false}
            />
          </mesh>
          {showLabels && numbered(i) && (
            // W Laboratorium kamera stoi blisko, a numer rosnący z odległością zasłaniałby tułów: stały rozmiar.
            <Html center distanceFactor={editable ? undefined : 10} style={{ pointerEvents: 'none' }}>
              <span
                style={{
                  display: 'block',
                  fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                  fontSize: 10,
                  fontWeight: 700,
                  color: i === selected || dense ? '#0a0908' : '#f3ece3',
                  background: i === selected ? '#EF3B24' : dense ? '#f3ece3' : 'transparent',
                  padding: i === selected || dense ? '1px 4px' : 0,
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
    </group>
  );
}
