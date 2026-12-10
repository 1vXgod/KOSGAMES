import { Text } from '@react-three/drei';
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier';
import { useT } from '../../i18n';
import signFont from '../assets/bricolage-grotesque-700.woff?url';
import type { ZoneDefinition } from './registry';

function Sign({
  title,
  subtitle,
  width,
  accent,
  position,
}: {
  title: string;
  subtitle: string;
  width: number;
  accent: string;
  position: [number, number, number];
}) {
  return (
    <group position={position}>
      <mesh castShadow>
        <boxGeometry args={[width, 1.9, 0.2]} />
        <meshStandardMaterial color="#14152a" roughness={0.6} />
      </mesh>
      <mesh position={[0, -0.98, 0.02]}>
        <boxGeometry args={[width, 0.08, 0.24]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={1.4}
          toneMapped={false}
        />
      </mesh>
      <Text
        font={signFont}
        position={[0, 0.2, 0.12]}
        fontSize={0.9}
        maxWidth={width - 0.4}
        anchorX="center"
        anchorY="middle"
        color={accent}
        outlineWidth={0.02}
        outlineColor="#0c0d1b"
        material-toneMapped={false}
      >
        {title}
      </Text>
      <Text
        font={signFont}
        position={[0, -0.55, 0.12]}
        fontSize={0.32}
        anchorX="center"
        anchorY="middle"
        color="#e9e7f5"
        letterSpacing={0.12}
      >
        {subtitle.toUpperCase()}
      </Text>
    </group>
  );
}

function Building({ zone }: { zone: ZoneDefinition }) {
  const t = useT();
  const [w, h, d] = zone.size;
  const windowRows = Math.max(1, Math.floor((h - 4) / 2.4));
  const windowCols = Math.max(2, Math.floor(w / 3));
  return (
    <>
      <CuboidCollider args={[w / 2, h / 2, d / 2]} position={[0, h / 2, 0]} />
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={zone.wall} roughness={0.85} />
      </mesh>
      {/* Roof trim */}
      <mesh position={[0, h + 0.2, 0]} castShadow>
        <boxGeometry args={[w + 0.6, 0.4, d + 0.6]} />
        <meshStandardMaterial color="#1b1c33" roughness={0.7} />
      </mesh>
      {/* Door with a lit frame (closed until the zone opens) */}
      <mesh position={[0, 1.4, d / 2 + 0.02]}>
        <planeGeometry args={[2.4, 2.8]} />
        <meshStandardMaterial color="#0c0d1b" roughness={0.4} />
      </mesh>
      <mesh position={[0, 2.9, d / 2 + 0.05]}>
        <boxGeometry args={[2.8, 0.12, 0.1]} />
        <meshStandardMaterial
          color={zone.accent}
          emissive={zone.accent}
          emissiveIntensity={1.2}
          toneMapped={false}
        />
      </mesh>
      {/* Warm windows on the facade */}
      {Array.from({ length: windowRows }, (_, row) =>
        Array.from({ length: windowCols }, (_, col) => {
          const x = (col - (windowCols - 1) / 2) * (w / windowCols);
          if (row === 0 && Math.abs(x) < 2) return null; // keep the door clear
          const lit = (row + col + zone.id.length) % 3 !== 0;
          return (
            <mesh key={`${row}-${col}`} position={[x, 1.8 + row * 2.4, d / 2 + 0.02]}>
              <planeGeometry args={[1.2, 1.3]} />
              <meshStandardMaterial
                color={lit ? '#ffd88a' : '#22243d'}
                emissive={lit ? '#f5b841' : '#000000'}
                emissiveIntensity={lit ? 0.9 : 0}
              />
            </mesh>
          );
        }),
      )}
      <Sign
        title={t(zone.nameKey)}
        subtitle={t('world.zone.soon')}
        width={Math.min(w - 1, 10)}
        accent={zone.accent}
        position={[0, h - 1.4, d / 2 + 0.15]}
      />
    </>
  );
}

const SANDBOX_BORDERS: readonly (readonly [x: number, z: number, sx: number, sz: number])[] = [
  [0, 1.5, 3, 0.15],
  [0, -1.5, 3, 0.15],
  [1.5, 0, 0.15, 3],
  [-1.5, 0, 0.15, 3],
];

/** An open-air playground (swing frame, slide, sandbox) under an entrance arch. */
function Playground({ zone }: { zone: ZoneDefinition }) {
  const t = useT();
  const [w, , d] = zone.size;
  const wood = '#9a6b3f';
  return (
    <>
      {/* Sand floor */}
      <mesh position={[0, 0.02, 0]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#c9a46a" roughness={1} />
      </mesh>
      {/* Swing frame */}
      <group position={[-w / 4, 0, -1]}>
        {[-2, 2].map((x) => (
          <group key={x}>
            <CylinderCollider args={[1.5, 0.15]} position={[x, 1.5, 0]} />
            <mesh position={[x, 1.5, 0]} castShadow>
              <cylinderGeometry args={[0.12, 0.12, 3, 10]} />
              <meshStandardMaterial color={wood} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 3, 0]} rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.1, 0.1, 4.4, 10]} />
          <meshStandardMaterial color={wood} />
        </mesh>
        {[-0.9, 0.9].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh position={[0, 0.7, 0]} castShadow>
              <boxGeometry args={[0.7, 0.08, 0.35]} />
              <meshStandardMaterial color={zone.accent} />
            </mesh>
            {[-0.3, 0.3].map((rx) => (
              <mesh key={rx} position={[rx, 1.85, 0]}>
                <cylinderGeometry args={[0.015, 0.015, 2.3, 4]} />
                <meshStandardMaterial color="#d8d6e8" metalness={0.6} roughness={0.3} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      {/* Slide: a platform and a ramp */}
      <group position={[w / 4, 0, -1]}>
        <CuboidCollider args={[0.8, 1, 0.8]} position={[0, 1, -1.4]} />
        <mesh position={[0, 1, -1.4]} castShadow receiveShadow>
          <boxGeometry args={[1.6, 2, 1.6]} />
          <meshStandardMaterial color={wood} />
        </mesh>
        <group position={[0, 1, 1.2]} rotation-x={0.6}>
          <CuboidCollider args={[0.5, 0.08, 1.9]} />
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1, 0.16, 3.8]} />
            <meshStandardMaterial color={zone.accent} roughness={0.4} />
          </mesh>
        </group>
      </group>
      {/* Sandbox border */}
      <group position={[0, 0, 3]}>
        {SANDBOX_BORDERS.map(([x, z, sx, sz]) => (
          <group key={`${x}-${z}`}>
            <CuboidCollider args={[sx / 2, 0.15, sz / 2]} position={[x, 0.15, z]} />
            <mesh position={[x, 0.15, z]} castShadow receiveShadow>
              <boxGeometry args={[sx, 0.3, sz]} />
              <meshStandardMaterial color={wood} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Entrance arch with the sign */}
      {[-4, 4].map((x) => (
        <group key={x}>
          <CuboidCollider args={[0.2, 2.5, 0.2]} position={[x, 2.5, d / 2]} />
          <mesh position={[x, 2.5, d / 2]} castShadow>
            <boxGeometry args={[0.4, 5, 0.4]} />
            <meshStandardMaterial color={wood} />
          </mesh>
        </group>
      ))}
      <Sign
        title={t(zone.nameKey)}
        subtitle={t('world.zone.soon')}
        width={8.4}
        accent={zone.accent}
        position={[0, 5.2, d / 2]}
      />
    </>
  );
}

export function Landmark({ zone }: { zone: ZoneDefinition }) {
  const [x, z] = zone.position;
  return (
    <RigidBody
      type="fixed"
      colliders={false}
      position={[x, 0, z]}
      rotation={[0, zone.rotationY, 0]}
    >
      {zone.kind === 'building' ? <Building zone={zone} /> : <Playground zone={zone} />}
    </RigidBody>
  );
}
