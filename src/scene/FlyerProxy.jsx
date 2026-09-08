import { resolvePose, deg } from '../poses/schema.js';
import { FLIGHT_ALTITUDE } from './dimensions.js';
import { SEG } from './segments.js';

/**
 * Schematyczna sylwetka sterowana kątami stawów.
 *
 * To jest jednocześnie proteza i specyfikacja: w Fazie 2 siatkę zastąpi model
 * z Mixamo, ale hierarchia stawów i interfejs (`pose` jako prop) zostają.
 * Dzięki temu podmiana modelu nie dotyka systemu pozycji.
 *
 * Proporcje odpowiadają człowiekowi 1,8 m — bez tego nie widać, jak ciasna
 * jest realna komora 4,2 m.
 */

const SUIT = { color: '#e3d9cd', roughness: 0.72, metalness: 0.05 };
const HELMET = { color: '#EF3B24', roughness: 0.35, metalness: 0.15 };

/** Kończyna zwisająca od punktu zaczepienia w dół (lokalne -Y). */
function Bone({ length, radius, material = SUIT, children }) {
  return (
    <>
      <mesh position-y={-length / 2} castShadow>
        <capsuleGeometry args={[radius, length, 4, 10]} />
        <meshStandardMaterial {...material} />
      </mesh>
      <group position-y={-length}>{children}</group>
    </>
  );
}

function Arm({ side, joints }) {
  // Lewa ręka jest po +X, prawa po -X — odbicie idzie przez znak przy abdukcji.
  const sign = side === 'left' ? 1 : -1;
  const { shoulder, elbow } = joints;

  return (
    <group position={[sign * SEG.shoulderSpan, SEG.torso * 0.92, 0]}>
      <group
        rotation-z={sign * deg(shoulder.abduct)}
        rotation-x={-deg(shoulder.forward)}
      >
        <Bone length={SEG.upperArm} radius={0.052}>
          <group rotation-x={-deg(elbow.bend)}>
            <Bone length={SEG.forearm} radius={0.044}>
              <mesh position-y={-0.045} castShadow>
                <sphereGeometry args={[0.052, 10, 8]} />
                <meshStandardMaterial {...SUIT} />
              </mesh>
            </Bone>
          </group>
        </Bone>
      </group>
    </group>
  );
}

function Leg({ side, joints }) {
  const sign = side === 'left' ? 1 : -1;
  const { hip, knee } = joints;

  return (
    <group position={[sign * SEG.hipSpan, 0, 0]}>
      <group rotation-z={sign * deg(hip.spread)} rotation-x={deg(hip.extend)}>
        <Bone length={SEG.thigh} radius={0.072}>
          <group rotation-x={deg(knee.bend)}>
            <Bone length={SEG.shin} radius={0.055}>
              {/* Stopa wystaje do przodu od kostki */}
              <mesh position={[0, -0.03, SEG.foot / 2 - 0.05]} castShadow>
                <boxGeometry args={[0.09, 0.06, SEG.foot]} />
                <meshStandardMaterial {...SUIT} />
              </mesh>
            </Bone>
          </group>
        </Bone>
      </group>
    </group>
  );
}

export function FlyerProxy({ pose, altitude = FLIGHT_ALTITUDE }) {
  const left = resolvePose(pose, 'left');
  const right = resolvePose(pose, 'right');
  const { spine, neck } = left; // symetryczne z definicji

  return (
    <group
      position-y={altitude}
      rotation-x={deg(pose.body.pitch)}
      rotation-y={deg(pose.body.yaw)}
      rotation-z={deg(pose.body.roll)}
    >
      {/* Biodra — punkt zaczepienia całej postaci */}
      <mesh castShadow>
        <capsuleGeometry args={[0.115, 0.12, 4, 12]} />
        <meshStandardMaterial {...SUIT} />
      </mesh>

      <Leg side="left" joints={left} />
      <Leg side="right" joints={right} />

      {/* Kręgosłup: dodatni `arch` odchyla tors do tyłu (łuk plecowy) */}
      <group rotation-x={-deg(spine.arch)}>
        <mesh position-y={SEG.torso / 2} castShadow>
          <capsuleGeometry args={[0.135, SEG.torso * 0.8, 4, 12]} />
          <meshStandardMaterial {...SUIT} />
        </mesh>

        <Arm side="left" joints={left} />
        <Arm side="right" joints={right} />

        {/* Szyja i kask */}
        <group position-y={SEG.torso} rotation-x={-deg(neck.pitch)}>
          <mesh position-y={SEG.neck / 2} castShadow>
            <capsuleGeometry args={[0.045, SEG.neck, 3, 8]} />
            <meshStandardMaterial {...SUIT} />
          </mesh>
          <mesh position-y={SEG.neck + SEG.headRadius} castShadow>
            <sphereGeometry args={[SEG.headRadius, 16, 14]} />
            <meshStandardMaterial {...HELMET} />
          </mesh>
          {/* Wizjer — pokazuje, w którą stronę patrzy */}
          <mesh position={[0, SEG.neck + SEG.headRadius, SEG.headRadius * 0.82]}>
            <sphereGeometry args={[SEG.headRadius * 0.55, 12, 10]} />
            <meshStandardMaterial color="#15100e" roughness={0.15} metalness={0.6} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
