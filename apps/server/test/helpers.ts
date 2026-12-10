import { createDb, type Database, type DbConnection } from '@kosgames/db';
import { createDatabase, dropDatabase, uniqueDatabaseName } from '@kosgames/db/testing';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { inject } from 'vitest';
import { buildApp, type App } from '../src/app.js';
import { DEFAULT_RATE_LIMITS, sessionCookieName, type AppConfig } from '../src/config.js';
import { MemoryMailer } from '../src/mail/index.js';

export const ORIGIN = 'http://localhost:5173';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const relaxed = { max: 10_000, timeWindow: 60_000 };
  return {
    env: 'test',
    host: '127.0.0.1',
    port: 0,
    appUrl: ORIGIN,
    allowedOrigins: [ORIGIN],
    cookie: { name: sessionCookieName(false), secure: false },
    trustProxy: false,
    logLevel: 'silent',
    databaseUrl: '',
    mail: {
      transport: 'smtp',
      from: 'KOSGAMES <test@kosgames.local>',
      smtp: { host: 'localhost', port: 1025, secure: false },
    },
    // Generous limits so ordinary tests never trip them; rate-limit tests override.
    rateLimits: {
      login: relaxed,
      register: relaxed,
      forgotPassword: relaxed,
      resendVerification: relaxed,
    },
    // Cheap argon2 parameters keep the suite fast (production uses DEFAULT_ARGON2).
    argon2: { memoryCost: 4096, timeCost: 2, parallelism: 1 },
    ...overrides,
  };
}

export { DEFAULT_RATE_LIMITS };

export interface TestContext {
  app: App;
  server: FastifyInstance;
  db: Database;
  pool: DbConnection['pool'];
  mailer: MemoryMailer;
  config: AppConfig;
  close: () => Promise<void>;
}

/** A fresh database (cloned from the migrated template) and app instance. */
export async function createTestContext(
  options: { config?: Partial<AppConfig>; realtime?: boolean } = {},
): Promise<TestContext> {
  const adminUrl = inject('pgAdminUrl');
  const name = uniqueDatabaseName();
  const url = await createDatabase(adminUrl, name, inject('templateDatabase'));
  const { db, pool, close: closeDb } = createDb(url, { max: 10 });
  const mailer = new MemoryMailer();
  const config = testConfig({ ...options.config, databaseUrl: url });
  const app = await buildApp({ config, db, mailer, logger: false, realtime: options.realtime });
  await app.server.ready();

  return {
    app,
    server: app.server,
    db,
    pool,
    mailer,
    config,
    close: async () => {
      await app.server.close();
      await closeDb();
      await dropDatabase(adminUrl, name);
    },
  };
}

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  cookie?: string | undefined;
  origin?: string | null;
  headers?: Record<string, string>;
}

export function request(
  server: FastifyInstance,
  method: Method,
  url: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<LightMyRequestResponse> {
  const headers: Record<string, string> = { ...options.headers };
  if (options.origin !== null) headers.origin = options.origin ?? ORIGIN;
  if (options.cookie) headers.cookie = options.cookie;
  if (body !== undefined) headers['content-type'] ??= 'application/json';
  return server.inject({
    method,
    url,
    headers,
    ...(body !== undefined
      ? { payload: typeof body === 'string' ? body : JSON.stringify(body) }
      : {}),
  });
}

/** `name=value` for the session cookie set by a response, if any. */
export function sessionCookieFrom(response: LightMyRequestResponse, cookieName: string) {
  const cookie = response.cookies.find((c) => c.name === cookieName);
  return cookie && cookie.value ? `${cookie.name}=${cookie.value}` : undefined;
}

let counter = 0;
export function uniqueUser(prefix = 'player') {
  counter += 1;
  const id = `${Date.now().toString(36)}${counter}`;
  return {
    email: `${prefix}.${id}@example.com`,
    username: `${prefix}_${id}`.slice(0, 20),
    password: 'correct horse battery staple',
  };
}

export async function registerUser(ctx: TestContext, user = uniqueUser()) {
  const response = await request(ctx.server, 'POST', '/auth/register', user);
  if (response.statusCode !== 201) {
    throw new Error(`register failed: ${response.statusCode} ${response.body}`);
  }
  const cookie = sessionCookieFrom(response, ctx.config.cookie.name);
  if (!cookie) throw new Error('register did not set a session cookie');
  const body = response.json<{ user: { id: string; email: string; username: string } }>();
  return { ...user, cookie, user: body.user };
}

/** Extracts the token from the most recent email link sent to `to` with `path`. */
export async function tokenFromEmail(
  ctx: TestContext,
  to: string,
  path: '/verify-email' | '/reset-password',
) {
  await ctx.app.background.idle();
  const message = ctx.mailer.to(to).findLast((m) => m.text.includes(path));
  if (!message) throw new Error(`no ${path} email sent to ${to}`);
  const match = new RegExp(`${path}\\?token=([A-Za-z0-9_-]+)`).exec(message.text);
  if (!match?.[1]) throw new Error('no token in email');
  return match[1];
}
