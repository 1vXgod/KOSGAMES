import { useFrame, useThree } from '@react-three/fiber';
import {
  CapsuleCollider,
  RigidBody,
  useRapier,
  type RapierCollider,
  type RapierRigidBody,
} from '@react-three/rapier';
import { useEffect, useRef, type RefObject } from 'react';
import {
  ACCELERATION,
  GRAVITY,
  JUMP_SPEED,
  PLAYER_CENTER_Y as CENTER_Y,
  PLAYER_HALF_HEIGHT as HALF_HEIGHT,
  PLAYER_RADIUS as RADIUS,
  RESPAWN_Y,
  SPRINT_SPEED,
  WALK_SPEED,
} from '@kosgames/shared';
import { MathUtils, Vector3, type Group } from 'three';
import { SPAWN_POSITION, type PlayerSnapshot } from './player-state';

// Capsule: total height 1.8 m (2 × half-height + 2 × radius). Movement numbers are
// shared with the server, which validates every position this controller reports.

const CAMERA_HEIGHT = 1.5; // look-at point above the feet
const MIN_DISTANCE = 2.5;
const MAX_DISTANCE = 10;
const MIN_PITCH = -0.45; // looking slightly up
const MAX_PITCH = 1.2; // looking down
const BASE_LOOK_SPEED = 0.0022; // radians per pixel at sensitivity 1

interface PlayerProps {
  keys: RefObject<Set<string>>;
  /** True while the pointer is locked and the game takes input. */
  active: boolean;
  mouseSensitivity: number;
  motionReduced: boolean;
  /** Survives remounts (e.g. when graphics settings rebuild the canvas). */
  snapshot: RefObject<PlayerSnapshot>;
}

const INITIAL_BODY_POSITION: [number, number, number] = [
  SPAWN_POSITION[0],
  SPAWN_POSITION[1] + CENTER_Y + 0.05,
  SPAWN_POSITION[2],
];

const forward = new Vector3();
const right = new Vector3();
const wish = new Vector3();
const target = new Vector3();
const cameraDir = new Vector3();

/** Capsule character driven by Rapier's kinematic character controller, with a
 *  third-person camera that pulls in when scenery is between it and the player. */
export function Player({
  keys,
  active,
  mouseSensitivity,
  motionReduced,
  snapshot: snapshotRef,
}: PlayerProps) {
  const { world, rapier } = useRapier();
  const gl = useThree((state) => state.gl);
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const model = useRef<Group>(null);
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const velocity = useRef(new Vector3());
  const grounded = useRef(false);
  const jumpHeld = useRef(false);
  const cameraDistance = useRef<number | null>(null);
  const bob = useRef(0);
  const look = useRef({ sensitivity: mouseSensitivity, active });
  useEffect(() => {
    look.current = { sensitivity: mouseSensitivity, active };
  }, [mouseSensitivity, active]);

  useEffect(() => {
    const kcc = world.createCharacterController(0.02);
    kcc.setUp({ x: 0, y: 1, z: 0 });
    kcc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    kcc.setMinSlopeSlideAngle((35 * Math.PI) / 180);
    kcc.enableAutostep(0.35, 0.2, false);
    kcc.enableSnapToGround(0.3);
    kcc.setApplyImpulsesToDynamicBodies(true);
    controller.current = kcc;
    return () => {
      world.removeCharacterController(kcc);
      controller.current = null;
    };
  }, [world]);

  // Resume from the last known position (the canvas is rebuilt when graphics settings change).
  useEffect(() => {
    const { x, y, z } = snapshotRef.current.position;
    body.current?.setTranslation({ x, y: y + CENTER_Y + 0.05, z }, true);
  }, [snapshotRef]);

  // Mouse look and wheel zoom, only while the pointer is locked to the canvas.
  useEffect(() => {
    const snapshot = snapshotRef.current;
    const onMove = (event: MouseEvent) => {
      if (!look.current.active || document.pointerLockElement !== gl.domElement) return;
      const speed = BASE_LOOK_SPEED * look.current.sensitivity;
      snapshot.yaw -= event.movementX * speed;
      snapshot.pitch = MathUtils.clamp(
        snapshot.pitch + event.movementY * speed,
        MIN_PITCH,
        MAX_PITCH,
      );
    };
    const onWheel = (event: WheelEvent) => {
      if (!look.current.active) return;
      snapshot.distance = MathUtils.clamp(
        snapshot.distance + event.deltaY * 0.01,
        MIN_DISTANCE,
        MAX_DISTANCE,
      );
    };
    document.addEventListener('mousemove', onMove);
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      document.removeEventListener('mousemove', onMove);
      window.removeEventListener('wheel', onWheel);
    };
  }, [gl, snapshotRef]);

  useFrame((state, rawDelta) => {
    const snapshot = snapshotRef.current;
    const camera = state.camera;
    const rb = body.current;
    const col = collider.current;
    const kcc = controller.current;
    if (!rb || !col || !kcc) return;
    // Clamp long frames (tab switches) so the character never tunnels.
    const delta = Math.min(rawDelta, 1 / 20);
    const pressed = keys.current;
    const input = active ? pressed : new Set<string>();

    // Desired horizontal velocity relative to the camera's yaw.
    forward.set(-Math.sin(snapshot.yaw), 0, -Math.cos(snapshot.yaw));
    right.set(-forward.z, 0, forward.x);
    wish.set(0, 0, 0);
    if (input.has('KeyW') || input.has('ArrowUp')) wish.add(forward);
    if (input.has('KeyS') || input.has('ArrowDown')) wish.sub(forward);
    if (input.has('KeyD') || input.has('ArrowRight')) wish.add(right);
    if (input.has('KeyA') || input.has('ArrowLeft')) wish.sub(right);
    const moving = wish.lengthSq() > 0;
    const sprinting = moving && (input.has('ShiftLeft') || input.has('ShiftRight'));
    if (moving) wish.normalize().multiplyScalar(sprinting ? SPRINT_SPEED : WALK_SPEED);

    const v = velocity.current;
    const blend = 1 - Math.exp(-ACCELERATION * delta);
    v.x += (wish.x - v.x) * blend;
    v.z += (wish.z - v.z) * blend;

    // Gravity and jumping (one jump per press).
    const jumpPressed = input.has('Space');
    if (grounded.current) {
      v.y = -1; // keep contact with the ground and slopes
      if (jumpPressed && !jumpHeld.current) v.y = JUMP_SPEED;
    } else {
      v.y -= GRAVITY * delta;
    }
    jumpHeld.current = jumpPressed;

    kcc.computeColliderMovement(col, { x: v.x * delta, y: v.y * delta, z: v.z * delta });
    const movement = kcc.computedMovement();
    const wasRising = v.y > 0;
    grounded.current = kcc.computedGrounded() && !wasRising;
    // Bumped a ceiling while rising: start falling.
    if (wasRising && movement.y < v.y * delta * 0.5) v.y = 0;

    // The server moved us (spawn, reconnection restore, or a rejected move).
    if (snapshot.teleport) {
      const t = snapshot.teleport;
      snapshot.teleport = null;
      rb.setTranslation({ x: t.x, y: t.y, z: t.z }, true);
      v.set(0, 0, 0);
    }

    const current = rb.translation();
    const next = {
      x: current.x + movement.x,
      y: current.y + movement.y,
      z: current.z + movement.z,
    };
    if (next.y < RESPAWN_Y) {
      next.x = SPAWN_POSITION[0];
      next.y = SPAWN_POSITION[1] + CENTER_Y + 0.5;
      next.z = SPAWN_POSITION[2];
      v.set(0, 0, 0);
    }
    rb.setNextKinematicTranslation(next);
    snapshot.position.set(next.x, next.y - CENTER_Y, next.z);
    snapshot.center.set(next.x, next.y, next.z);
    snapshot.movement = grounded.current
      ? moving
        ? sprinting
          ? 'run'
          : 'walk'
        : 'idle'
      : v.y > 0
        ? 'jump'
        : 'fall';

    // Face the direction of travel.
    if (model.current && moving) {
      const heading = Math.atan2(v.x, v.z);
      const turn = Math.atan2(
        Math.sin(heading - model.current.rotation.y),
        Math.cos(heading - model.current.rotation.y),
      );
      model.current.rotation.y += turn * Math.min(1, delta * 12);
    }
    if (model.current) snapshot.facing = model.current.rotation.y;

    // Third-person camera with collision: cast a ray from the head toward the camera.
    target.set(next.x, next.y - CENTER_Y + CAMERA_HEIGHT, next.z);
    cameraDir
      .set(
        Math.sin(snapshot.yaw) * Math.cos(snapshot.pitch),
        Math.sin(snapshot.pitch),
        Math.cos(snapshot.yaw) * Math.cos(snapshot.pitch),
      )
      .normalize();
    const previous = cameraDistance.current ?? snapshot.distance;
    let allowed = snapshot.distance;
    const ray = new rapier.Ray(target, cameraDir);
    const hit = world.castRay(ray, snapshot.distance + 0.3, true, undefined, undefined, col, rb);
    if (hit) allowed = Math.max(0.6, hit.timeOfImpact - 0.3);
    // Pull in instantly when blocked; ease back out when the view clears.
    const distance =
      allowed < previous ? allowed : MathUtils.lerp(previous, allowed, 1 - Math.exp(-6 * delta));
    cameraDistance.current = distance;

    let sway = 0;
    if (!motionReduced && grounded.current && moving) {
      bob.current += delta * (sprinting ? 13 : 9);
      sway = Math.sin(bob.current) * (sprinting ? 0.06 : 0.035);
    }
    camera.position.copy(target).addScaledVector(cameraDir, distance);
    camera.position.y += sway;
    camera.lookAt(target.x, target.y + sway * 0.5, target.z);
  });

  return (
    <RigidBody
      ref={body}
      type="kinematicPosition"
      colliders={false}
      position={INITIAL_BODY_POSITION}
      enabledRotations={[false, false, false]}
    >
      <CapsuleCollider ref={collider} args={[HALF_HEIGHT, RADIUS]} />
      <group ref={model}>
        <mesh castShadow>
          <capsuleGeometry args={[RADIUS, HALF_HEIGHT * 2, 8, 16]} />
          <meshStandardMaterial color="#f5b841" roughness={0.45} />
        </mesh>
        {/* Visor shows which way the character faces */}
        <mesh position={[0, 0.45, RADIUS - 0.04]} castShadow>
          <boxGeometry args={[0.42, 0.14, 0.12]} />
          <meshStandardMaterial color="#14152a" roughness={0.2} metalness={0.4} />
        </mesh>
      </group>
    </RigidBody>
  );
}
