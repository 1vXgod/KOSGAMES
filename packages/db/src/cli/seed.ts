/**
 * Seeds the LOCAL DEVELOPMENT database with demo accounts. Idempotent.
 * Refuses to run when NODE_ENV=production.
 */
import argon2 from 'argon2';
import { createDb } from '../client.js';
import { loadRootEnv } from '../env.js';
import { profiles, userSettings, users } from '../schema.js';

loadRootEnv();

if (process.env.NODE_ENV === 'production') {
  console.error(
    'Refusing to seed: NODE_ENV is "production". The seed is for local development only.',
  );
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env first.');
  process.exit(1);
}

const DEMO_PASSWORD = 'kosgames-demo';
const demoUsers = [
  {
    email: 'demo@kosgames.local',
    username: 'Demo',
    displayName: 'Demo Player',
    bio: 'Seeded demo account.',
  },
  {
    email: 'mira@kosgames.local',
    username: 'Mira',
    displayName: 'Mira K.',
    bio: 'Darts first, questions later.',
  },
];

const { db, close } = createDb(url, { max: 2 });
try {
  const passwordHash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id });
  for (const demo of demoUsers) {
    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({
          email: demo.email,
          username: demo.username,
          passwordHash,
          emailVerifiedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ id: users.id });
      if (!created) {
        console.info(`  - ${demo.username} already exists, skipped`);
        return;
      }
      await tx
        .insert(profiles)
        .values({ userId: created.id, displayName: demo.displayName, bio: demo.bio });
      await tx.insert(userSettings).values({ userId: created.id });
      console.info(`  + ${demo.username} <${demo.email}>`);
    });
  }
  console.info(`Seed complete. Demo password for all seeded accounts: ${DEMO_PASSWORD}`);
} catch (error) {
  console.error('Seed failed:', error);
  process.exitCode = 1;
} finally {
  await close();
}
