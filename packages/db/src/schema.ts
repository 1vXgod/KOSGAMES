import {
  BIO_MAX_LENGTH,
  DEFAULT_SETTINGS,
  DISPLAY_NAME_MAX_LENGTH,
  GRAPHICS_QUALITIES,
  LANGUAGES,
  MOUSE_SENSITIVITY_MAX,
  MOUSE_SENSITIVITY_MIN,
  OJRO_STARTING_BALANCE,
  VOLUME_MAX,
  VOLUME_MIN,
  type AvatarConfig,
} from '@kosgames/shared';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  index,
  inet,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const graphicsQualityEnum = pgEnum('graphics_quality', GRAPHICS_QUALITIES);
export const languageEnum = pgEnum('language', LANGUAGES);

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Always stored lowercased (enforced by a CHECK constraint). */
    email: text('email').notNull(),
    /** Stored as typed; uniqueness is case-insensitive via an index on lower(username). */
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    emailVerifiedAt: timestamptz('email_verified_at'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('users_email_unique').on(t.email),
    uniqueIndex('users_username_lower_unique').on(sql`lower(${t.username})`),
    check('users_email_lowercase', sql`${t.email} = lower(${t.email})`),
  ],
);

/**
 * Login sessions. `id` is the SHA-256 (hex) of the random token held in the session
 * cookie; the raw token is never stored.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    expiresAt: timestamptz('expires_at').notNull(),
    lastSeenAt: timestamptz('last_seen_at').notNull().defaultNow(),
    userAgent: text('user_agent'),
    ip: inet('ip'),
  },
  (t) => [
    index('sessions_user_id_idx').on(t.userId),
    index('sessions_expires_at_idx').on(t.expiresAt),
  ],
);

/** Single-use email verification links (SHA-256 of the token, 24h lifetime). */
export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    expiresAt: timestamptz('expires_at').notNull(),
    usedAt: timestamptz('used_at'),
  },
  (t) => [
    index('email_verification_tokens_user_id_idx').on(t.userId),
    index('email_verification_tokens_expires_at_idx').on(t.expiresAt),
  ],
);

/** Single-use password reset links (SHA-256 of the token, 1h lifetime). */
export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    expiresAt: timestamptz('expires_at').notNull(),
    usedAt: timestamptz('used_at'),
  },
  (t) => [
    index('password_reset_tokens_user_id_idx').on(t.userId),
    index('password_reset_tokens_expires_at_idx').on(t.expiresAt),
  ],
);

// ---------------------------------------------------------------------------
// Profile and settings
// ---------------------------------------------------------------------------

export const profiles = pgTable(
  'profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    bio: text('bio').notNull().default(''),
    avatarConfig: jsonb('avatar_config').$type<AvatarConfig>().notNull().default({}),
    /** Server-owned currency. No API endpoint lets a client write it. */
    ojroBalance: bigint('ojro_balance', { mode: 'number' })
      .notNull()
      .default(OJRO_STARTING_BALANCE),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check('profiles_ojro_balance_nonnegative', sql`${t.ojroBalance} >= 0`),
    check(
      'profiles_display_name_length',
      sql`char_length(${t.displayName}) between 1 and ${sql.raw(String(DISPLAY_NAME_MAX_LENGTH))}`,
    ),
    check('profiles_bio_length', sql`char_length(${t.bio}) <= ${sql.raw(String(BIO_MAX_LENGTH))}`),
  ],
);

export const userSettings = pgTable(
  'user_settings',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    graphicsQuality: graphicsQualityEnum('graphics_quality')
      .notNull()
      .default(DEFAULT_SETTINGS.graphicsQuality),
    masterVolume: smallint('master_volume').notNull().default(DEFAULT_SETTINGS.masterVolume),
    musicVolume: smallint('music_volume').notNull().default(DEFAULT_SETTINGS.musicVolume),
    mouseSensitivity: doublePrecision('mouse_sensitivity')
      .notNull()
      .default(DEFAULT_SETTINGS.mouseSensitivity),
    /** Disables camera sway and (later) the drunk screen effect. */
    motionReduced: boolean('motion_reduced').notNull().default(DEFAULT_SETTINGS.motionReduced),
    language: languageEnum('language').notNull().default(DEFAULT_SETTINGS.language),
    updatedAt: timestamptz('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check(
      'user_settings_master_volume_range',
      sql`${t.masterVolume} between ${sql.raw(String(VOLUME_MIN))} and ${sql.raw(String(VOLUME_MAX))}`,
    ),
    check(
      'user_settings_music_volume_range',
      sql`${t.musicVolume} between ${sql.raw(String(VOLUME_MIN))} and ${sql.raw(String(VOLUME_MAX))}`,
    ),
    check(
      'user_settings_mouse_sensitivity_range',
      sql`${t.mouseSensitivity} between ${sql.raw(String(MOUSE_SENSITIVITY_MIN))} and ${sql.raw(String(MOUSE_SENSITIVITY_MAX))}`,
    ),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type Profile = typeof profiles.$inferSelect;
export type UserSettingsRow = typeof userSettings.$inferSelect;
