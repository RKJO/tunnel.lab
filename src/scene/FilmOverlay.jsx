import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { filmPlane } from './filmEye.js';

const filmed = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 50, aspect: 1 };
// Metres in front of the film's camera. The film is drawn over everything, so this only has to lie inside the view.
const AHEAD = 1;
// How much of the film shows over the scene: the flyer and the avatar both stay visible.
const SEEN = 0.5;

/**
 * The playing film laid over the scene where the film's camera saw it (`eye`, see `filmEye.js`), half see-through:
 * where the avatar and the flyer part, the Track and the film disagree. Owner 2026-11-11: the avatar should
 * mirror the film's head, arms and back; this shows where it does not.
 */
export function FilmOverlay({ element, eye }) {
  const mesh = useRef();
  const texture = useMemo(() => {
    const t = new THREE.VideoTexture(element);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [element]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(() => {
    if (!mesh.current) return;
    eye(filmed);
    filmPlane(filmed, AHEAD, mesh.current);
  });
  return (
    <mesh ref={mesh} renderOrder={1000} frustumCulled={false}>
      <planeGeometry />
      <meshBasicMaterial map={texture} transparent opacity={SEEN} depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
