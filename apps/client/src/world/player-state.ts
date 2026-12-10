import { Vector3 } from 'three';

export const SPAWN_POSITION: [number, number, number] = [0, 0, 12];

export interface PlayerSnapshot {
  position: Vector3;
  yaw: number;
  pitch: number;
  distance: number;
}

export function createPlayerSnapshot(): PlayerSnapshot {
  return { position: new Vector3(...SPAWN_POSITION), yaw: 0, pitch: 0.35, distance: 6 };
}
