import { Client } from '@colyseus/sdk';
import { users } from '@kosgames/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestContext,
  ORIGIN,
  registerUser,
  uniqueUser,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
let endpoint: string;

beforeAll(async () => {
  ctx = await createTestContext({ realtime: true });
  await ctx.server.listen({ host: '127.0.0.1', port: 0 });
  const address = ctx.server.server.address();
  if (!address || typeof address === 'string') throw new Error('no address');
  endpoint = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await ctx?.close();
});

const client = (headers: Record<string, string>) => new Client(endpoint, { headers });

async function verifiedAccount() {
  const account = await registerUser(ctx, uniqueUser('rt'));
  await ctx.db
    .update(users)
    .set({ emailVerifiedAt: new Date() })
    .where(eq(users.id, account.user.id));
  return account;
}

describe('Colyseus world room authentication', () => {
  it('lets a verified user with a valid session cookie join the world room', async () => {
    const account = await verifiedAccount();
    const room = await client({ Cookie: account.cookie, Origin: ORIGIN }).joinOrCreate('world');
    try {
      expect(room.roomId).toBeTruthy();
      expect(room.sessionId).toBeTruthy();
    } finally {
      await room.leave();
    }
  });

  it('rejects a join without a session cookie', async () => {
    await expect(client({ Origin: ORIGIN }).joinOrCreate('world')).rejects.toMatchObject({
      code: 401,
    });
  });

  it('rejects a join with an invalid or logged-out session', async () => {
    await expect(
      client({
        Cookie: `${ctx.config.cookie.name}=${'x'.repeat(43)}`,
        Origin: ORIGIN,
      }).joinOrCreate('world'),
    ).rejects.toMatchObject({ code: 401 });
  });

  it('rejects an unverified account (multiplayer requires a verified email)', async () => {
    const account = await registerUser(ctx, uniqueUser('unv'));
    await expect(
      client({ Cookie: account.cookie, Origin: ORIGIN }).joinOrCreate('world'),
    ).rejects.toMatchObject({ code: 403 });
  });

  it('rejects matchmaking from a foreign origin even with a valid cookie', async () => {
    const account = await verifiedAccount();
    await expect(
      client({ Cookie: account.cookie, Origin: 'https://evil.example' }).joinOrCreate('world'),
    ).rejects.toMatchObject({ code: 403 });
  });
});
