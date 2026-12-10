import {
  apiErrorBodySchema,
  authResponseSchema,
  isApiErrorCode,
  okResponseSchema,
  ownProfileResponseSchema,
  publicProfileResponseSchema,
  settingsResponseSchema,
  type ApiErrorCode,
  type AuthUser,
  type LoginInput,
  type OwnProfile,
  type PublicProfile,
  type RegisterInput,
  type Settings,
  type UpdateProfileInput,
  type UpdateSettingsInput,
} from '@kosgames/shared';
import type { z } from 'zod';

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';

export type ClientErrorCode = ApiErrorCode | 'NETWORK_ERROR' | 'BAD_RESPONSE';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ClientErrorCode;
  readonly fields: Record<string, string>;
  readonly retryAfterSeconds: number | undefined;

  constructor(
    status: number,
    code: ClientErrorCode,
    message: string,
    extra: { fields?: Record<string, string>; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = extra.fields ?? {};
    this.retryAfterSeconds = extra.retryAfterSeconds;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

let unauthorizedHandler: (() => void) | undefined;

/** Called whenever the API reports that the session is missing or expired. */
export function onUnauthorized(handler: () => void): void {
  unauthorizedHandler = handler;
}

async function request<S extends z.ZodType>(
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  schema: S | null,
  body?: unknown,
): Promise<z.output<S>> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server.');
  }

  if (!response.ok) {
    const parsed = apiErrorBodySchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) {
      throw new ApiError(
        response.status,
        response.status >= 500 ? 'INTERNAL_ERROR' : 'BAD_RESPONSE',
        response.statusText,
      );
    }
    const { code, message, fields, retryAfterSeconds } = parsed.data.error;
    const error = new ApiError(
      response.status,
      isApiErrorCode(code) ? code : 'BAD_RESPONSE',
      message,
      {
        ...(fields ? { fields } : {}),
        ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      },
    );
    if (error.code === 'UNAUTHENTICATED') unauthorizedHandler?.();
    throw error;
  }

  if (schema === null || response.status === 204) return undefined as z.output<S>;
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new ApiError(response.status, 'BAD_RESPONSE', 'Unexpected response from the server.');
  }
  return parsed.data;
}

export const api = {
  me: async (): Promise<AuthUser> => (await request('GET', '/auth/me', authResponseSchema)).user,
  register: async (input: RegisterInput): Promise<AuthUser> =>
    (await request('POST', '/auth/register', authResponseSchema, input)).user,
  login: async (input: LoginInput): Promise<AuthUser> =>
    (await request('POST', '/auth/login', authResponseSchema, input)).user,
  logout: () => request('POST', '/auth/logout', null),
  verifyEmail: (token: string) =>
    request('POST', '/auth/verify-email', okResponseSchema, { token }),
  resendVerification: () => request('POST', '/auth/resend-verification', okResponseSchema),
  forgotPassword: (email: string) =>
    request('POST', '/auth/forgot-password', okResponseSchema, { email }),
  resetPassword: (token: string, password: string) =>
    request('POST', '/auth/reset-password', okResponseSchema, { token, password }),

  getProfile: async (): Promise<OwnProfile> =>
    (await request('GET', '/profiles/me', ownProfileResponseSchema)).profile,
  updateProfile: async (input: UpdateProfileInput): Promise<OwnProfile> =>
    (await request('PATCH', '/profiles/me', ownProfileResponseSchema, input)).profile,
  getPublicProfile: async (username: string): Promise<PublicProfile> =>
    (await request('GET', `/profiles/${encodeURIComponent(username)}`, publicProfileResponseSchema))
      .profile,

  getSettings: async (): Promise<Settings> =>
    (await request('GET', '/settings', settingsResponseSchema)).settings,
  updateSettings: async (input: UpdateSettingsInput): Promise<Settings> =>
    (await request('PATCH', '/settings', settingsResponseSchema, input)).settings,
};
