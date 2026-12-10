import type { MessageKey } from '../../i18n';

/**
 * Landmarks around the plaza. Each zone is a self-contained entry: later milestones
 * attach an interior, a trigger volume and a minigame to it (see ../minigames).
 * In Milestone 1 they are placeholder buildings with a sign and no interaction.
 */
export interface ZoneDefinition {
  id: 'pub' | 'skender-poly' | 'bowling' | 'billiards' | 'arcade' | 'childhood';
  nameKey: MessageKey;
  /** Ground position of the zone's centre, in metres. */
  position: readonly [x: number, z: number];
  /** Rotation around Y; 0 means the front faces +Z. Buildings face the plaza centre. */
  rotationY: number;
  kind: 'building' | 'playground';
  /** Footprint width, height and depth in metres. */
  size: readonly [width: number, height: number, depth: number];
  wall: string;
  accent: string;
}

const RING = 30;

/** Places a zone on the ring around the plaza, facing the centre. */
function onRing(angleDeg: number): Pick<ZoneDefinition, 'position' | 'rotationY'> {
  const angle = (angleDeg * Math.PI) / 180;
  const x = Math.sin(angle) * RING;
  const z = Math.cos(angle) * RING;
  return { position: [x, z], rotationY: Math.atan2(-x, -z) };
}

export const ZONES: readonly ZoneDefinition[] = [
  {
    id: 'pub',
    nameKey: 'world.zone.pub',
    kind: 'building',
    size: [14, 8, 10],
    wall: '#6b3a2e',
    accent: '#f5b841',
    ...onRing(180),
  },
  {
    id: 'skender-poly',
    nameKey: 'world.zone.skenderPoly',
    kind: 'building',
    size: [12, 11, 10],
    wall: '#2f3b6b',
    accent: '#7c8cff',
    ...onRing(120),
  },
  {
    id: 'bowling',
    nameKey: 'world.zone.bowling',
    kind: 'building',
    size: [16, 7, 11],
    wall: '#3d2f5c',
    accent: '#ff6b5b',
    ...onRing(60),
  },
  {
    id: 'billiards',
    nameKey: 'world.zone.billiards',
    kind: 'building',
    size: [11, 7, 9],
    wall: '#1f4a3c',
    accent: '#4fd1a5',
    ...onRing(-60),
  },
  {
    id: 'arcade',
    nameKey: 'world.zone.arcade',
    kind: 'building',
    size: [12, 9, 10],
    wall: '#4a1f4f',
    accent: '#ff5bd1',
    ...onRing(-120),
  },
  {
    id: 'childhood',
    nameKey: 'world.zone.childhood',
    kind: 'playground',
    size: [16, 4, 12],
    wall: '#5c4a2f',
    accent: '#ffd166',
    ...onRing(0),
  },
];
