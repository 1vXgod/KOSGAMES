import { z } from 'zod';
import { avatarConfigSchema } from './schemas/profile.js';
import { settingsSchema } from './schemas/settings.js';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export const API_ERROR_CODES = [
  'BAD_REQUEST',
  'VALIDATION_ERROR',
  'INVALID_CREDENTIALS',
  'UNAUTHENTICATED',
  'EMAIL_NOT_VERIFIED',
  'DUPLICATE_ACCOUNT',
  'ALREADY_VERIFIED',
  'TOKEN_INVALID',
  'TOKEN_EXPIRED',
  'TOKEN_USED',
  'CSRF_REJECTED',
  'NOT_FOUND',
  'UNSUPPORTED_MEDIA_TYPE',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

const errorCodeSet: ReadonlySet<string> = new Set(API_ERROR_CODES);

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && errorCodeSet.has(value);
}

/** Every non-2xx JSON response from the API has this shape. */
export const apiErrorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    /** Field path → validation message key (see VALIDATION_MESSAGES). */
    fields: z.record(z.string(), z.string()).optional(),
    retryAfterSeconds: z.number().optional(),
  }),
});

export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

const isoDate = z.iso.datetime({ offset: true });

/** The signed-in user's own account (includes private fields such as email). */
export const authUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  username: z.string(),
  emailVerified: z.boolean(),
  emailVerifiedAt: isoDate.nullable(),
  createdAt: isoDate,
});

export const authResponseSchema = z.object({ user: authUserSchema });

/** The signed-in user's own profile. `ojroBalance` is read-only for clients. */
export const ownProfileSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  bio: z.string(),
  avatarConfig: avatarConfigSchema,
  ojroBalance: z.number().int().nonnegative(),
  createdAt: isoDate,
});

export const ownProfileResponseSchema = z.object({ profile: ownProfileSchema });

/** What other players may see about a user. */
export const publicProfileSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  bio: z.string(),
  avatarConfig: avatarConfigSchema,
  memberSince: isoDate,
});

export const publicProfileResponseSchema = z.object({ profile: publicProfileSchema });

export const settingsResponseSchema = z.object({ settings: settingsSchema });

/** Generic acknowledgement for endpoints that return no data. */
export const okResponseSchema = z.object({ ok: z.literal(true) });

export type AuthUser = z.infer<typeof authUserSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
export type OwnProfile = z.infer<typeof ownProfileSchema>;
export type OwnProfileResponse = z.infer<typeof ownProfileResponseSchema>;
export type PublicProfile = z.infer<typeof publicProfileSchema>;
export type PublicProfileResponse = z.infer<typeof publicProfileResponseSchema>;
export type SettingsResponse = z.infer<typeof settingsResponseSchema>;
export type OkResponse = z.infer<typeof okResponseSchema>;
