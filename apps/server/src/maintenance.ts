import { emailVerificationTokens, passwordResetTokens, type Database } from '@kosgames/db';
import { lt } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';
import type { SessionService } from './auth/sessions.js';

const HOUR = 60 * 60 * 1000;

/** Deletes expired sessions and one-time tokens. */
export async function cleanupExpired(db: Database, sessions: SessionService) {
  const now = new Date();
  const expiredSessions = await sessions.deleteExpired();
  const verification = await db
    .delete(emailVerificationTokens)
    .where(lt(emailVerificationTokens.expiresAt, now))
    .returning({ id: emailVerificationTokens.tokenHash });
  const resets = await db
    .delete(passwordResetTokens)
    .where(lt(passwordResetTokens.expiresAt, now))
    .returning({ id: passwordResetTokens.tokenHash });
  return { sessions: expiredSessions, tokens: verification.length + resets.length };
}

/** Runs cleanup now and then hourly. Returns a stop function. */
export function startMaintenance(deps: {
  db: Database;
  sessions: SessionService;
  log: FastifyBaseLogger;
}): () => void {
  const run = () => {
    cleanupExpired(deps.db, deps.sessions)
      .then((result) => deps.log.debug(result, 'expired sessions and tokens removed'))
      .catch((error: unknown) => deps.log.error({ err: error }, 'cleanup failed'));
  };
  run();
  const timer = setInterval(run, HOUR);
  timer.unref();
  return () => clearInterval(timer);
}
