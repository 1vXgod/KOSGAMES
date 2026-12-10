import { NETWORK_TICK_HZ, PLAYER_HALF_HEIGHT, PLAYER_RADIUS } from '@kosgames/shared';
import { Billboard, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { Vector3, type Group, type Mesh } from 'three';
import signFont from './assets/bricolage-grotesque-700.woff?url';
import { lerpAngle } from './net/interpolation';
import { livePoses } from './net/live-poses';
import { roomConnection, useRoomStore, type PlayerView } from './net/room-store';
import { requestTeleport, type PlayerSnapshot } from './player-state';

const SEND_INTERVAL = 1 / NETWORK_TICK_HZ;

/**
 * Sends the local player's pose at 20 Hz (only when it changed), applies teleports
 * from the server, and records the camera as the voice listener.
 */
export function NetworkSync({ snapshot }: { snapshot: RefObject<PlayerSnapshot> }) {
  const elapsed = useRef(0);
  useFrame((state, delta) => {
    const s = snapshot.current;
    const teleport = roomConnection.pendingTeleport;
    if (teleport) {
      roomConnection.pendingTeleport = null;
      requestTeleport(s, teleport);
    }
    const camera = state.camera;
    livePoses.listener.position.copy(camera.position);
    camera.getWorldDirection(livePoses.listener.forward);
    livePoses.listener.up.copy(camera.up);

    elapsed.current += delta;
    if (elapsed.current < SEND_INTERVAL) return;
    elapsed.current %= SEND_INTERVAL;
    // Skip until the controller has produced a real position.
    if (s.center.lengthSq() === 0) return;
    roomConnection.sendMove({
      x: s.center.x,
      y: s.center.y,
      z: s.center.z,
      yaw: s.facing,
      state: s.movement,
    });
  });
  return null;
}

function Crown() {
  return (
    <group position={[0, 0.32, 0]}>
      <mesh>
        <cylinderGeometry args={[0.16, 0.13, 0.12, 5]} />
        <meshStandardMaterial color="#f5c542" metalness={0.6} roughness={0.3} emissive="#7a5a00" />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh
          key={i}
          position={[
            Math.sin((i / 5) * Math.PI * 2) * 0.14,
            0.11,
            Math.cos((i / 5) * Math.PI * 2) * 0.14,
          ]}
        >
          <coneGeometry args={[0.035, 0.1, 6]} />
          <meshStandardMaterial color="#f5c542" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

function RemotePlayer({ player }: { player: PlayerView }) {
  const group = useRef<Group>(null);
  const body = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const facing = useRef<number | null>(null);
  useEffect(() => () => void livePoses.remote.delete(player.userId), [player.userId]);

  useFrame((_, delta) => {
    const buffer = roomConnection.buffers.get(player.sessionId);
    const pose = buffer?.sample(performance.now());
    if (!pose || !group.current || !body.current) return;
    group.current.position.set(pose.x, pose.y, pose.z);
    // Smooth the facing on top of the interpolated yaw.
    facing.current =
      facing.current === null
        ? pose.yaw
        : lerpAngle(facing.current, pose.yaw, Math.min(1, delta * 12));
    body.current.rotation.y = facing.current;
    let tracked = livePoses.remote.get(player.userId);
    if (!tracked) {
      tracked = new Vector3();
      livePoses.remote.set(player.userId, tracked);
    }
    tracked.copy(group.current.position);
    if (ring.current) {
      const s = player.speaking ? 1 + Math.sin(performance.now() / 120) * 0.08 : 1;
      ring.current.scale.setScalar(s);
    }
  });

  const tagColor = player.connected ? '#ffffff' : '#9aa0b4';
  return (
    <group ref={group} name={`remote-${player.sessionId}`}>
      <group ref={body}>
        <mesh castShadow>
          <capsuleGeometry args={[PLAYER_RADIUS, PLAYER_HALF_HEIGHT * 2, 8, 16]} />
          <meshStandardMaterial
            color={player.connected ? '#6ec6ff' : '#5a6273'}
            roughness={0.45}
            transparent
            opacity={player.connected ? 1 : 0.55}
          />
        </mesh>
        <mesh position={[0, 0.45, PLAYER_RADIUS - 0.04]} castShadow>
          <boxGeometry args={[0.42, 0.14, 0.12]} />
          <meshStandardMaterial color="#14152a" roughness={0.2} metalness={0.4} />
        </mesh>
      </group>
      <Billboard position={[0, PLAYER_HALF_HEIGHT + PLAYER_RADIUS + 0.45, 0]}>
        {player.isHost && <Crown />}
        <Text
          font={signFont}
          fontSize={0.24}
          color={tagColor}
          outlineWidth={0.02}
          outlineColor="#14152a"
          anchorY="middle"
        >
          {player.displayName}
        </Text>
        {player.speaking && (
          <mesh ref={ring} position={[0, -0.24, 0]}>
            <ringGeometry args={[0.07, 0.1, 24]} />
            <meshBasicMaterial color="#5dff9a" />
          </mesh>
        )}
      </Billboard>
    </group>
  );
}

/** Every other player in the room, drawn from the interpolation buffers. */
export function RemotePlayers() {
  const players = useRoomStore((s) => s.players);
  const me = useRoomStore((s) => s.sessionId);
  return (
    <>
      {players
        .filter((p) => p.sessionId !== me)
        .map((p) => (
          <RemotePlayer key={p.sessionId} player={p} />
        ))}
    </>
  );
}
