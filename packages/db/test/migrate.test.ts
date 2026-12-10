import { OJRO_STARTING_BALANCE } from '@kosgames/shared';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/migrate.js';
import {
  createDatabase,
  dropDatabase,
  startTestPostgres,
  uniqueDatabaseName,
  type TestPostgres,
} from '../src/testing/index.js';

let server: TestPostgres;
let dbName: string;
let dbUrl: string;
let client: pg.Client;

beforeAll(async () => {
  server = await startTestPostgres();
  dbName = uniqueDatabaseName('kosgames_migrate');
  dbUrl = await createDatabase(server.adminUrl, dbName);
});

afterAll(async () => {
  await client?.end();
  if (dbName) await dropDatabase(server.adminUrl, dbName);
  await server?.stop();
});

async function query<T extends pg.QueryResultRow>(text: string, values: unknown[] = []) {
  return (await client.query<T>(text, values)).rows;
}

describe('migrations', () => {
  it('migrate a fresh database up cleanly, and a second run is a no-op', async () => {
    await runMigrations(dbUrl);
    await expect(runMigrations(dbUrl)).resolves.toBeUndefined();

    client = new pg.Client({ connectionString: dbUrl });
    await client.connect();

    const tables = await query<{ table_name: string }>(
      `select table_name from information_schema.tables
       where table_schema = 'public' order by table_name`,
    );
    expect(tables.map((t) => t.table_name)).toEqual([
      'email_verification_tokens',
      'password_reset_tokens',
      'profiles',
      'sessions',
      'user_settings',
      'users',
    ]);
  });

  it('creates the expected indexes', async () => {
    const indexes = await query<{ indexname: string }>(
      `select indexname from pg_indexes where schemaname = 'public'`,
    );
    expect(indexes.map((i) => i.indexname)).toEqual(
      expect.arrayContaining([
        'users_email_unique',
        'users_username_lower_unique',
        'sessions_user_id_idx',
        'sessions_expires_at_idx',
        'email_verification_tokens_user_id_idx',
        'password_reset_tokens_user_id_idx',
      ]),
    );
  });

  it('enforces case-insensitive username and lowercase email uniqueness in the database', async () => {
    await query(
      `insert into users (email, username, password_hash) values ('a@example.com', 'Arta', 'x')`,
    );
    await expect(
      query(
        `insert into users (email, username, password_hash) values ('b@example.com', 'ARTA', 'x')`,
      ),
    ).rejects.toMatchObject({ code: '23505', constraint: 'users_username_lower_unique' });
    await expect(
      query(
        `insert into users (email, username, password_hash) values ('a@example.com', 'Other', 'x')`,
      ),
    ).rejects.toMatchObject({ code: '23505', constraint: 'users_email_unique' });
    await expect(
      query(
        `insert into users (email, username, password_hash) values ('Up@Example.com', 'Up', 'x')`,
      ),
    ).rejects.toMatchObject({ code: '23514', constraint: 'users_email_lowercase' });
  });

  it('applies profile and settings defaults and constraints', async () => {
    const [user] = await query<{ id: string }>(`select id from users where username = 'Arta'`);
    await query(`insert into profiles (user_id, display_name) values ($1, 'Arta')`, [user!.id]);
    await query(`insert into user_settings (user_id) values ($1)`, [user!.id]);

    const [profile] = await query<{ ojro_balance: string; bio: string; avatar_config: object }>(
      `select ojro_balance, bio, avatar_config from profiles where user_id = $1`,
      [user!.id],
    );
    expect(Number(profile!.ojro_balance)).toBe(OJRO_STARTING_BALANCE);
    expect(profile!.bio).toBe('');
    expect(profile!.avatar_config).toEqual({});

    const [settings] = await query(`select * from user_settings where user_id = $1`, [user!.id]);
    expect(settings).toMatchObject({
      graphics_quality: 'medium',
      master_volume: 80,
      music_volume: 60,
      mouse_sensitivity: 1,
      motion_reduced: false,
      language: 'en',
    });

    await expect(
      query(`update profiles set ojro_balance = -1 where user_id = $1`, [user!.id]),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      query(`update user_settings set master_volume = 101 where user_id = $1`, [user!.id]),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('cascades user deletion to dependent rows', async () => {
    const [user] = await query<{ id: string }>(`select id from users where username = 'Arta'`);
    await query(
      `insert into sessions (id, user_id, expires_at) values ('hash', $1, now() + interval '1 day')`,
      [user!.id],
    );
    await query(`delete from users where id = $1`, [user!.id]);
    const counts = await query<{ n: string }>(
      `select (select count(*) from sessions) + (select count(*) from profiles)
            + (select count(*) from user_settings) as n`,
    );
    expect(Number(counts[0]!.n)).toBe(0);
  });
});
