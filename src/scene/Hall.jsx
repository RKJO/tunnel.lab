import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Environment, Lightformer } from '@react-three/drei';
import { CHAMBER, DOOR, HALL } from './dimensions.js';
import { rng } from './sky.js';

/**
 * Paleta hali „Studio” — wybrana z makiet 2026-10-08 (A beton / D deski; „Hala dzienna”
 * i „Arena” odrzucone): ciemne wnętrze jak dotychczasowe tło studia, komora i flyer jako jedyne
 * jasne rzeczy w kadrze. Ściany jaśniejsze niż w makiecie (właściciel: „ściany giną”).
 */
const COLORS = { wall: '#7a736e', ceiling: '#0d0c0b', entry: '#3a332e', frame: '#2b2826', panel: '#f2efe8' };
/** Podłoga wg `scenery.hall`: kolor mnożony przez teksturę; kafel w metrach. */
const FLOORS = {
  concrete: { color: '#2a2724', tile: 4.7 },
  wood: { color: '#ffffff', tile: 2.4 },
};

/** Kąt biegunowy (x = cos, z = sin) → obrót płaszczyzny, której przód (+Z) patrzy na oś komory. */
const facingCentre = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));

/** Beton: biały kafel z ziarnem (mnożony przez kolor podłogi) i szwem płyty na brzegu. */
function concreteCanvas(rnd, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = `rgba(0,0,0,${(rnd() * 0.35).toFixed(3)})`;
    ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 3, 1 + rnd() * 3);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
  return c;
}

/**
 * Deski: kafel 2,4 m = 15 desek po 16 cm, długość 1,2 m, styki mijane; słoje jako faliste linie
 * o okresie dzielącym kafel, żeby powtórzenie nie miało szwu.
 */
function woodCanvas(rnd, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const planks = 15;
  const pw = size / planks;
  const pl = size / 2;
  for (let i = 0; i < planks; i++) {
    const off = rnd() * pl;
    for (let j = -1; j <= 2; j++) {
      const y0 = j * pl + off;
      ctx.fillStyle = `hsl(${22 + rnd() * 10}, ${38 + rnd() * 12}%, ${24 + rnd() * 10}%)`;
      ctx.fillRect(i * pw, y0, pw, pl);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(i * pw, y0, pw, 2);
    }
    const lines = 5 + Math.floor(rnd() * 4);
    ctx.strokeStyle = `rgba(0,0,0,${(0.12 + rnd() * 0.15).toFixed(2)})`;
    ctx.lineWidth = 1;
    for (let k = 0; k < lines; k++) {
      const x = i * pw + (k + 0.5) * (pw / lines);
      const amp = 1 + rnd() * 2.5;
      const f = (Math.PI * 2 * (1 + Math.floor(rnd() * 4))) / size;
      const ph = rnd() * Math.PI * 2;
      ctx.beginPath();
      for (let y = 0; y <= size; y += 4) ctx.lineTo(x + Math.sin(y * f + ph) * amp, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(i * pw, 0, 1.5, size);
  }
  return c;
}

/**
 * Tekstury z kodu. Podłoga w DWÓCH meshach: wewnętrzny ośmiokąt
 * (`HALL.shadowFloor`) łapie cienie, zewnętrzny pierścień nie — PCF liczony na całym ekranie
 * kosztował programowy WebGL w e2e sekundy na klatkę. Obie części mają UV rozpięte na własnym
 * promieniu, więc klon tekstury dla środka dostaje `repeat`/`offset` tak, by wzór szedł bez szwu:
 * uv_zewn = (x/R+1)/2, uv_wewn = (x/r+1)/2 → repeat·r/R i offset repeat·(R−r)/(2R).
 * Ściany: płótno owinięte na obwód (u) i wysokość (v), góra płótna = góra ściany (flipY); pionowy
 * gradient, okrągła poświata wokół każdego panelu (panel k na u = (k+½)/sides, bo narożniki walca
 * są na wielokrotnościach 45°) i WYPIECZONA jasność faset — ściany są bez oświetlenia.
 */
function useHallTextures(floor) {
  const textures = useMemo(() => {
    const rnd = rng(7); // ziarno stałe: zrzuty e2e i porównania dla właściciela mają być powtarzalne
    const wood = floor === 'wood';
    const floorTex = new THREE.CanvasTexture(wood ? woodCanvas(rnd) : concreteCanvas(rnd));
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.anisotropy = 4;
    if (wood) floorTex.colorSpace = THREE.SRGBColorSpace;
    const repeat = (2 * HALL.radius) / FLOORS[floor].tile;
    floorTex.repeat.set(repeat, repeat);
    const inner = floorTex.clone();
    const r = HALL.shadowFloor / HALL.radius;
    inner.repeat.set(repeat * r, repeat * r);
    inner.offset.set((repeat * (1 - r)) / 2, (repeat * (1 - r)) / 2);
    inner.needsUpdate = true;

    const W = 1024;
    const H = 256;
    const wall = document.createElement('canvas');
    wall.width = W;
    wall.height = H;
    const ctx = wall.getContext('2d');
    const panelPx = (1 - HALL.panelY / HALL.height) * H;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#585858');
    g.addColorStop(panelPx / H, '#8c8c8c');
    g.addColorStop(1, '#4a4a4a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    /*
     * Ściany i sufit są bez oświetlenia (`meshBasicMaterial`): pokrywają większość ekranu, a każdy
     * oświetlany materiał liczył światła na każdym pikselu — przy renderze 1920×1080 na programowym
     * WebGL w e2e klatka trwała sekundy i „Przerwij” nie dawało się kliknąć. Jasność faset wypiekamy
     * tu: ściana k ma normalną do środka (−cos a, 0, −sin a), światło kierunkowe stoi w (3,5, 8, 4)
     * jak w TunnelScenery — ciemniej przez półprzezroczystą czerń na ścianach odwróconych od światła.
     */
    const L = new THREE.Vector3(3.5, 8, 4).normalize();
    for (let k = 0; k < HALL.sides; k++) {
      const a = ((k + 0.5) / HALL.sides) * Math.PI * 2;
      const lambert = Math.max(0, -Math.cos(a) * L.x - Math.sin(a) * L.z);
      const dark = 1 - Math.min(1, 0.55 + 1.0 * lambert);
      ctx.fillStyle = `rgba(0,0,0,${dark.toFixed(3)})`;
      ctx.fillRect((k / HALL.sides) * W, 0, W / HALL.sides, H);
    }
    const pxX = W / (2 * Math.PI * HALL.radius);
    const pxY = H / HALL.height;
    const glowM = 4.5;
    for (let k = 0; k < HALL.sides; k++) {
      ctx.save();
      ctx.translate(((k + 0.5) / HALL.sides) * W, panelPx);
      ctx.scale(1, pxY / pxX);
      const rad = ctx.createRadialGradient(0, 0, 0, 0, 0, glowM * pxX);
      rad.addColorStop(0, 'rgba(255,255,255,0.85)');
      rad.addColorStop(0.3, 'rgba(255,255,255,0.35)');
      rad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rad;
      const s = glowM * pxX;
      ctx.fillRect(-s, -s, 2 * s, 2 * s);
      ctx.restore();
    }
    const wallTex = new THREE.CanvasTexture(wall);

    return { floorTex, floorTexInner: inner, wallTex };
  }, [floor]);

  useEffect(
    () => () => {
      textures.floorTex.dispose();
      textures.floorTexInner.dispose();
      textures.wallTex.dispose();
    },
    [textures]
  );

  return textures;
}

/**
 * Hala wokół komory (D9): podłoga, ośmiokątne ściany z panelami świetlnymi, sufit, górna część
 * tunelu nad szybą i strefa wejścia przy drzwiach. Same prymitywy, kilkanaście meshy — telefon
 * bez zmian. `floor`: 'wood' | 'concrete' (`scenery.hall`; 'none' nie montuje hali).
 *
 * Koszt klatki: ściany i sufit bez oświetlenia (jasność wypieczona w teksturze), podłoga na
 * `meshLambertMaterial` (światło i cień, bez PBR), tylko komora na materiałach z mapą otoczenia.
 * Na programowym WebGL w e2e pełnoekranowy Standard z IBL dawał 5 s na zrzut płótna i sekundy
 * na klatkę renderu wideo; Lambert/Basic nie czytają `scene.environment`, więc odbicia paneli
 * zostają tam, gdzie mają sens: na szkle i metalu komory.
 */
export const Hall = memo(function Hall({ floor = 'wood', showShell = true }) {
  const { floorTex, floorTexInner, wallTex } = useHallTextures(floor);
  const floorColor = FLOORS[floor].color;
  const apothem = HALL.radius * Math.cos(Math.PI / HALL.sides);
  // Środki ścian: `cylinderGeometry`, `circleGeometry` i `ringGeometry` stawiają narożniki
  // ośmiokąta na tych samych kątach (wielokrotności 45°), środki ścian wypadają pomiędzy.
  const panels = useMemo(
    () => Array.from({ length: HALL.sides }, (_, k) => ((k + 0.5) / HALL.sides) * Math.PI * 2),
    []
  );
  const shaftH = HALL.height - CHAMBER.height;

  return (
    <group>
      {/* Podłoga 1 cm pod siatką — bez walki o ten sam poziom (z-fighting) z płytami pierścienia.
          Z otworem na pierścień i siatkę: pod siatką widać zwężkę (`NetZone` w Chamber.jsx). */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01} receiveShadow>
        <ringGeometry args={[CHAMBER.radius + CHAMBER.netRing, HALL.shadowFloor, 64, 1]} />
        <meshLambertMaterial color={floorColor} map={floorTexInner} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
        <ringGeometry args={[HALL.shadowFloor, HALL.radius, HALL.sides, 1]} />
        <meshLambertMaterial color={floorColor} map={floorTex} />
      </mesh>

      {/* Ściany widać tylko od środka (BackSide): kamera odjechana za ścianę (do 20 m) widzi
          wnętrze hali, a nie mur. Bez światła — jasność faset siedzi w teksturze (wyżej). */}
      <mesh position-y={HALL.height / 2}>
        <cylinderGeometry args={[HALL.radius, HALL.radius, HALL.height, HALL.sides, 1, true]} />
        <meshBasicMaterial color={COLORS.wall} map={wallTex} side={THREE.BackSide} />
      </mesh>

      {/* Sufit — bez niego nad ścianami świeciła dziura w kolorze tła; Góra wisi niżej (7,2 m). */}
      <mesh rotation-x={Math.PI / 2} position-y={HALL.height}>
        <circleGeometry args={[HALL.radius, HALL.sides]} />
        <meshBasicMaterial color={COLORS.ceiling} />
      </mesh>

      {/*
        Górna część tunelu: nad szybą (5 m) komora biegnie dalej do sufitu i rozszerza się jak
        dyfuzor — bez tego rura kończyła się w powietrzu, otwarta od góry. Znika razem z szybą
        (właściciel 2026-10-08). Tylko ściany zewnętrzne (FrontSide): kamera Góra wisi w środku
        na 7,2 m i patrzy w dół, więc od wewnątrz nic nie widać.
      */}
      {showShell && (
        <mesh position-y={CHAMBER.height + shaftH / 2}>
          <cylinderGeometry
            args={[HALL.shaft.topRadius, CHAMBER.ringRadius + 0.08, shaftH, 48, 1, true]}
          />
          {/* Malowana stal, nie lustro: czarny lej ginął na tle ściany, chrom wyglądałby jak kielich. */}
          <meshStandardMaterial color="#8a8480" metalness={0.5} roughness={0.5} />
        </mesh>
      )}

      {/* Panele świetlne: tafla bez mapowania tonów (czysta biel) w ciemnej ramce. */}
      {panels.map((a) => (
        <group
          key={a}
          position={[Math.cos(a) * (apothem - 0.06), HALL.panelY, Math.sin(a) * (apothem - 0.06)]}
          rotation-y={facingCentre(a)}
        >
          <mesh position-z={-0.03}>
            <planeGeometry args={[HALL.panelW + 0.12, HALL.panelH + 0.12]} />
            <meshStandardMaterial color={COLORS.frame} roughness={0.6} metalness={0.3} />
          </mesh>
          <mesh>
            <planeGeometry args={[HALL.panelW, HALL.panelH]} />
            <meshBasicMaterial color={COLORS.panel} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/*
        Odbicia paneli na szybie i metalu komory: mapa otoczenia renderowana raz z prostokątów
        świetlnych w miejscach paneli (drei `Lightformer`), bez pliku HDRI. Słaba
        (`environmentIntensity`), żeby nie rozjaśniać reszty — to odbicia, nie światło sceny.
      */}
      <Environment frames={1} resolution={128} environmentIntensity={0.35}>
        {panels.map((a) => (
          <Lightformer
            key={a}
            form="rect"
            intensity={3}
            color={COLORS.panel}
            scale={[HALL.panelW, HALL.panelH, 1]}
            position={[Math.cos(a) * apothem, HALL.panelY, Math.sin(a) * apothem]}
            target={[0, HALL.panelY, 0]}
          />
        ))}
      </Environment>

      {/* Strefa wejścia przy drzwiach — ten sam obrót co `Door` w Chamber.jsx. */}
      <group rotation-y={-DOOR.angle}>
        <mesh
          rotation-x={-Math.PI / 2}
          position={[CHAMBER.radius + HALL.entry.depth / 2 + 0.05, 0.002, 0]}
          receiveShadow
        >
          <planeGeometry args={[HALL.entry.depth, HALL.entry.width]} />
          <meshLambertMaterial color={COLORS.entry} />
        </mesh>
      </group>
    </group>
  );
});
