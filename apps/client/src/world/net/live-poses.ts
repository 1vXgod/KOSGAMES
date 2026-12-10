import { Vector3 } from 'three';

/**
 * Where everyone is being drawn this frame, keyed by user id. Written by the scene
 * every frame (interpolated remote positions and the local camera) and read by the
 * voice graph to place each speaker in 3D.
 */
export const livePoses = {
  remote: new Map<string, Vector3>(),
  listener: { position: new Vector3(), forward: new Vector3(0, 0, -1), up: new Vector3(0, 1, 0) },
};
