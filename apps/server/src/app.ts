import fastifyCookie from '@fastify/cookie';
import fastifyRateLimit from '@fastify/rate-limit';
import type { Database } from '@kosgames/db';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { registerAuthRoutes } from './auth/routes.js';
import { PasswordHasher } from './auth/password.js';
import { AuthService } from './auth/service.js';
import { SessionService } from './auth/sessions.js';
import { BackgroundTasks } from './background.js';
import type { AppConfig } from './config.js';
import { AppError } from './errors.js';
import { registerCsrfProtection } from './http/csrf.js';
import { registerErrorHandling } from './http/errors.js';
import { registerSessionLoader } from './http/session.js';
import type { Mailer } from './mail/index.js';
import { registerProfileRoutes } from './profiles/routes.js';
import { attachRealtime } from './realtime/index.js';
import { registerSettingsRoutes } from './settings/routes.js';

export interface BuildAppOptions {
  config: AppConfig;
  db: Database;
  mailer: Mailer;
  /** Attach the Colyseus realtime server (one per process). Default: false. */
  realtime?: boolean;
  logger?: FastifyServerOptions['logger'];
}

export interface App {
  server: FastifyInstance;
  sessions: SessionService;
  background: BackgroundTasks;
}

export async function buildApp(options: BuildAppOptions): Promise<App> {
  const { config, db, mailer } = options;

  const server = Fastify({
    logger: options.logger ?? {
      level: config.logLevel,
      redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
    },
    trustProxy: config.trustProxy,
    bodyLimit: 16 * 1024,
  });

  // JSON bodies only: removing the text/plain parser means a cross-site HTML form
  // (which can only send urlencoded, multipart or text/plain) always gets a 415.
  server.removeContentTypeParser('text/plain');

  const background = new BackgroundTasks(server.log);
  const sessions = new SessionService(db);
  const hasher = new PasswordHasher(config.argon2);
  const auth = new AuthService({ db, config, mailer, hasher, sessions, background });

  registerErrorHandling(server);
  registerCsrfProtection(server, config.allowedOrigins);
  await server.register(fastifyCookie);
  await server.register(fastifyRateLimit, {
    global: false,
    errorResponseBuilder: (_request, context) =>
      new AppError(429, 'RATE_LIMITED', 'Too many attempts. Please wait and try again.', {
        retryAfterSeconds: Math.max(1, Math.ceil(context.ttl / 1000)),
      }),
  });
  registerSessionLoader(server, config, sessions);

  server.get('/health', () => ({ ok: true }));
  registerAuthRoutes(server, { config, auth, sessions });
  registerProfileRoutes(server, { db });
  registerSettingsRoutes(server, { db });

  if (options.realtime) {
    await attachRealtime(server, { config, sessions });
  }

  server.addHook('onClose', async () => {
    await background.idle();
  });

  return { server, sessions, background };
}
