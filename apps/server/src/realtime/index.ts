import {
  ServerError,
  Server as ColyseusServer,
  createAuthContext,
  matchMaker,
  type AuthContext,
} from '@colyseus/core';
// Not re-exported from the package root; same module instance as the core uses.
import { setTransport } from '@colyseus/core/Transport';
import { WebSocketTransport } from '@colyseus/ws-transport';
import type { ApiErrorBody } from '@kosgames/shared';
import type { FastifyInstance } from 'fastify';
import type { SessionService } from '../auth/sessions.js';
import type { AppConfig } from '../config.js';
import { isOriginAllowed, requestOrigin } from '../http/csrf.js';
import { createWorldRoom, WORLD_ROOM_NAME, type WorldPlayerAuth } from './world-room.js';

export { WORLD_ROOM_NAME } from './world-room.js';

function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/**
 * Attaches Colyseus to the Fastify HTTP server:
 * - WebSocket upgrades are handled by the Colyseus transport (cross-site upgrades are
 *   refused by an Origin check, which prevents cross-site WebSocket hijacking);
 * - matchmaking is a Fastify route, so it goes through the same CSRF check, and the
 *   room's onAuth reads the same session cookie as the HTTP API.
 * Must be called before the Fastify instance is ready.
 */
export async function attachRealtime(
  app: FastifyInstance,
  deps: { config: AppConfig; sessions: SessionService },
): Promise<void> {
  const { config, sessions } = deps;

  const authenticate = async (context: AuthContext): Promise<WorldPlayerAuth> => {
    const token = readCookie(context.headers.get('cookie'), config.cookie.name);
    const auth = token ? await sessions.validate(token, { touch: false }) : null;
    if (!auth) throw new ServerError(401, 'UNAUTHENTICATED');
    if (!auth.user.emailVerifiedAt) throw new ServerError(403, 'EMAIL_NOT_VERIFIED');
    return { userId: auth.user.id, username: auth.user.username };
  };

  const transport = new WebSocketTransport({
    beforeUpgrade: (_request, context) => {
      const origin = requestOrigin({
        origin: context.headers.get('origin'),
        referer: context.headers.get('referer'),
      });
      if (!isOriginAllowed(origin, config.allowedOrigins)) {
        return new Response('Forbidden origin', { status: 403 });
      }
      return undefined;
    },
  });

  const gameServer = new ColyseusServer({ transport, greet: false, gracefullyShutdown: false });
  gameServer.define(WORLD_ROOM_NAME, createWorldRoom(authenticate));

  transport.attachToServer(app.server);
  setTransport(transport);
  await matchMaker.accept();

  app.post<{ Params: { method: string; roomName: string } }>(
    '/matchmake/:method/:roomName',
    async (request, reply) => {
      const headers = new Headers();
      for (const [key, value] of Object.entries(request.headers)) {
        if (typeof value === 'string') headers.set(key, value);
        else if (Array.isArray(value)) headers.set(key, value.join(', '));
      }
      try {
        const reservation: unknown = await matchMaker.controller.invokeMethod(
          request.params.method,
          request.params.roomName,
          request.body ?? {},
          createAuthContext({ headers, remoteAddress: request.ip }),
        );
        return reservation;
      } catch (error) {
        const code = error instanceof ServerError ? error.code : 500;
        const status =
          code === 401 || code === 403 ? code : matchMaker.controller.getHttpStatus(code);
        const message = error instanceof Error ? error.message : 'Matchmaking failed';
        const known = message === 'UNAUTHENTICATED' || message === 'EMAIL_NOT_VERIFIED';
        return reply.status(status).send({
          error: {
            code: known ? message : status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
            message,
          },
        } satisfies ApiErrorBody);
      }
    },
  );

  app.addHook('onClose', async () => {
    await matchMaker.gracefullyShutdown();
    transport.shutdown();
  });
}
