import { Room, ServerError, type AuthContext, type Client } from '@colyseus/core';

/** What a joined client carries as `client.auth`. */
export interface WorldPlayerAuth {
  userId: string;
  username: string;
}

/** Validates the joining browser's session; throws a ServerError to reject. */
export type WorldAuthenticator = (context: AuthContext) => Promise<WorldPlayerAuth>;

export const WORLD_ROOM_NAME = 'world';
export const WORLD_MAX_PLAYERS = 50;

/**
 * The shared world room. Milestone 1 only wires authentication: a join is accepted
 * when the request carries a valid session cookie for a verified account (checked in
 * the static onAuth, during matchmaking, before a seat is reserved). Player state
 * and sync arrive in Milestone 2.
 */
export function createWorldRoom(authenticate: WorldAuthenticator) {
  return class WorldRoom extends Room {
    override maxClients = WORLD_MAX_PLAYERS;

    static override async onAuth(_token: string, _options: unknown, context: AuthContext) {
      return authenticate(context);
    }

    override onJoin(client: Client) {
      const auth = client.auth as WorldPlayerAuth | undefined;
      if (!auth) throw new ServerError(401, 'UNAUTHENTICATED');
    }
  };
}
