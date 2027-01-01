import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as THREE from 'three';
import { avatarUrl } from './avatars.js';
import { FLYER_HEIGHT } from './dimensions.js';
import { ROOT_BONE, applyPoseToBones, boneOf, collectBones } from './retarget.js';
import { cabinMaterial } from './samolotMaterial.js';
import { CREW, crewPose } from './zaloga.js';

/**
 * Skoczkowie, którzy czekają w kabinie i patrzą za wychodzącym (`zaloga.js`). To ten sam model co Skydiver w Niebie, więc nic
 * się nie dociąga; inne są kombinezony i pozy. Stoją w układzie samolotu, więc kołyszą się razem z nim.
 */
export function Jumpers({ entry, uniforms }) {
  return CREW.map((who) => <Jumper key={who.id} who={who} entry={entry} uniforms={uniforms} />);
}

const FEET = ['mixamorig:LeftToeBase', 'mixamorig:RightToeBase'];
const _v = new THREE.Vector3();

function Jumper({ who, entry, uniforms }) {
  const { scene } = useGLTF(avatarUrl('skydiver'));
  const group = useRef();

  const { model, bones, hips, toes, sole, materials } = useMemo(() => {
    const model = cloneSkinned(scene);
    const bones = collectBones(model);
    const materials = new Map();
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      if (!materials.has(o.material)) materials.set(o.material, cabinMaterial(o.material, uniforms, o.material.map ? who.suit : null));
      o.material = materials.get(o.material);
    });
    model.updateMatrixWorld(true);
    const y = (name) => boneOf(bones, name).getWorldPosition(_v).y;
    model.scale.setScalar((FLYER_HEIGHT * who.size) / (y('mixamorig:HeadTop_End') - y(FEET[0])));
    model.updateMatrixWorld(true);
    return {
      model, bones, materials,
      hips: boneOf(bones, ROOT_BONE).getWorldPosition(new THREE.Vector3()),
      toes: FEET.map((name) => boneOf(bones, name)),
      sole: 0.03 * who.size, // podeszwa pod stawem palców
    };
  }, [scene, who, uniforms]);
  useEffect(
    () => () => {
      model.traverse((o) => o.skeleton?.dispose());
      materials.forEach((m) => m.dispose());
    },
    [model, materials]
  );

  useFrame(() => {
    const { pose, lean, turn } = crewPose(who, entry.T);
    applyPoseToBones(bones, pose);
    const g = group.current;
    g.rotation.set(0, THREE.MathUtils.degToRad(turn), 0);
    g.children[0].rotation.x = THREE.MathUtils.degToRad(lean);
    // Niższa stopa dotyka podłogi, a obie stoją nad swoim miejscem: dzięki temu ugięcie kolan obniża biodra, a nie podnosi stóp.
    g.position.set(0, 0, 0);
    g.updateWorldMatrix(true, true);
    let low = Infinity;
    let [x, z] = [0, 0];
    for (const toe of toes) {
      g.parent.worldToLocal(toe.getWorldPosition(_v));
      low = Math.min(low, _v.y);
      x += _v.x / 2;
      z += _v.z / 2;
    }
    g.position.set(who.at[0] - x, sole - low, who.at[1] - z);
  });

  return (
    <group ref={group}>
      <group>
        <primitive object={model} position={[-hips.x, -hips.y, -hips.z]} />
      </group>
    </group>
  );
}
