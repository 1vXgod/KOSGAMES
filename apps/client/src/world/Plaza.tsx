import { WORLD_HALF_SIZE } from '@kosgames/shared';
import { Sky, Stars } from '@react-three/drei';
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier';
import { useLayoutEffect, useRef } from 'react';
import type { DirectionalLight } from 'three';
import { Landmark } from './zones/Landmark';
import { ZONES } from './zones/registry';

export { WORLD_HALF_SIZE };

const LAMPS = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
  return [Math.sin(angle) * 17, Math.cos(angle) * 17] as const;
});

const TREES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const radius = 46 + (i % 3) * 4;
  return [Math.sin(angle) * radius, Math.cos(angle) * radius, 0.85 + (i % 4) * 0.15] as const;
});

function Lighting({ shadows, shadowMapSize }: { shadows: boolean; shadowMapSize: number }) {
  const sun = useRef<DirectionalLight>(null);
  useLayoutEffect(() => {
    const light = sun.current;
    if (!light) return;
    const camera = light.shadow.camera;
    camera.left = -55;
    camera.right = 55;
    camera.top = 55;
    camera.bottom = -55;
    camera.near = 1;
    camera.far = 160;
    camera.updateProjectionMatrix();
    light.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    light.shadow.map?.dispose();
    light.shadow.map = null;
  }, [shadowMapSize]);

  return (
    <>
      <hemisphereLight args={['#9fa8ff', '#2a2238', 0.9]} />
      <directionalLight
        ref={sun}
        position={[-40, 50, 25]}
        intensity={2.2}
        color="#ffd2a1"
        castShadow={shadows}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
    </>
  );
}

function Fountain() {
  return (
    <RigidBody type="fixed" colliders={false}>
      <CylinderCollider args={[0.5, 4.2]} position={[0, 0.5, 0]} />
      <CylinderCollider args={[1.5, 0.6]} position={[0, 1.5, 0]} />
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[4.2, 4.4, 1, 40]} />
        <meshStandardMaterial color="#b9b4c9" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.95, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[3.8, 40]} />
        <meshStandardMaterial color="#3b6ea8" roughness={0.15} metalness={0.2} />
      </mesh>
      <mesh position={[0, 1.6, 0]} castShadow>
        <cylinderGeometry args={[0.45, 0.6, 3.2, 20]} />
        <meshStandardMaterial color="#d6d1e4" roughness={0.6} />
      </mesh>
      <mesh position={[0, 3.3, 0]} castShadow>
        <sphereGeometry args={[0.7, 24, 16]} />
        <meshStandardMaterial
          color="#f5b841"
          emissive="#f5b841"
          emissiveIntensity={0.6}
          metalness={0.5}
          roughness={0.3}
        />
      </mesh>
    </RigidBody>
  );
}

function Lamp({ x, z }: { x: number; z: number }) {
  return (
    <RigidBody type="fixed" colliders={false} position={[x, 0, z]}>
      <CylinderCollider args={[2, 0.15]} position={[0, 2, 0]} />
      <mesh position={[0, 2, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.12, 4, 8]} />
        <meshStandardMaterial color="#26283f" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 4.15, 0]}>
        <sphereGeometry args={[0.3, 16, 12]} />
        <meshStandardMaterial
          color="#ffe2a8"
          emissive="#ffc96b"
          emissiveIntensity={2}
          toneMapped={false}
        />
      </mesh>
    </RigidBody>
  );
}

function Tree({ x, z, scale }: { x: number; z: number; scale: number }) {
  return (
    <RigidBody type="fixed" colliders={false} position={[x, 0, z]} scale={scale}>
      <CylinderCollider args={[1.2, 0.35]} position={[0, 1.2, 0]} />
      <mesh position={[0, 1.2, 0]} castShadow>
        <cylinderGeometry args={[0.25, 0.35, 2.4, 8]} />
        <meshStandardMaterial color="#5b3d2a" />
      </mesh>
      <mesh position={[0, 3.6, 0]} castShadow>
        <coneGeometry args={[1.8, 3.6, 10]} />
        <meshStandardMaterial color="#2f6b4f" roughness={0.9} />
      </mesh>
    </RigidBody>
  );
}

/** Static scenery: ground, sky, lights, the fountain and the zone landmarks. */
export function Plaza({ shadows, shadowMapSize }: { shadows: boolean; shadowMapSize: number }) {
  const edge = WORLD_HALF_SIZE;
  return (
    <>
      <color attach="background" args={['#1a1b33']} />
      <fog attach="fog" args={['#2a2440', 60, 150]} />
      <Sky
        distance={4500}
        sunPosition={[-40, 6, 25]}
        turbidity={8}
        rayleigh={2.5}
        mieCoefficient={0.01}
        mieDirectionalG={0.9}
      />
      <Stars radius={180} depth={40} count={1500} factor={4} fade speed={0} />
      <Lighting shadows={shadows} shadowMapSize={shadowMapSize} />

      {/* Ground: a thick slab so fast falls cannot tunnel through it */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[edge + 20, 1, edge + 20]} position={[0, -1, 0]} />
        {/* Invisible walls at the edge of the playable area */}
        <CuboidCollider args={[edge, 10, 0.5]} position={[0, 10, edge]} />
        <CuboidCollider args={[edge, 10, 0.5]} position={[0, 10, -edge]} />
        <CuboidCollider args={[0.5, 10, edge]} position={[edge, 10, 0]} />
        <CuboidCollider args={[0.5, 10, edge]} position={[-edge, 10, 0]} />
      </RigidBody>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[(edge + 40) * 2, (edge + 40) * 2]} />
        <meshStandardMaterial color="#3a5a40" roughness={1} />
      </mesh>
      {/* Paved plaza and ring road */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]} receiveShadow>
        <circleGeometry args={[22, 64]} />
        <meshStandardMaterial color="#8a8399" roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.015, 0]} receiveShadow>
        <ringGeometry args={[9, 9.6, 64]} />
        <meshStandardMaterial color="#c9a46a" roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 0]} receiveShadow>
        <ringGeometry args={[22, 40, 64]} />
        <meshStandardMaterial color="#5f5a6e" roughness={0.95} />
      </mesh>

      <Fountain />
      {LAMPS.map(([x, z]) => (
        <Lamp key={`${x}-${z}`} x={x} z={z} />
      ))}
      {TREES.map(([x, z, scale]) => (
        <Tree key={`${x}-${z}`} x={x} z={z} scale={scale} />
      ))}
      {ZONES.map((zone) => (
        <Landmark key={zone.id} zone={zone} />
      ))}
    </>
  );
}
