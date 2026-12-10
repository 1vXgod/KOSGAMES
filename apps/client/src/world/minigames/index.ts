import type { ZoneDefinition } from '../zones/registry';

/**
 * Contract for minigames (pub darts, poker, bowling, …), which arrive in later
 * milestones. Each minigame lives in its own module under this folder, registers
 * itself here, and is mounted by the zone it belongs to. Outcomes that move OJRO
 * will be decided by the server, never by these client modules.
 *
 * No minigame exists in Milestone 1, so the registry is intentionally empty and
 * nothing in the UI links to one.
 */
export interface MinigameModule {
  id: string;
  zone: ZoneDefinition['id'];
  /** Loads the minigame's scene lazily, so its code is fetched only when played. */
  load: () => Promise<{ default: React.ComponentType<{ onExit: () => void }> }>;
}

export const MINIGAMES: readonly MinigameModule[] = [];
