import { z } from 'zod';
import {
  CHAT_MESSAGE_MAX_LENGTH,
  ROOM_CAPACITY_DEFAULT,
  ROOM_CAPACITY_MAX,
  ROOM_CAPACITY_MIN,
  ROOM_CODE_PATTERN,
  ROOM_NAME_MAX_LENGTH,
  ROOM_PASSWORD_MAX_LENGTH,
  ROOM_PASSWORD_MIN_LENGTH,
  ROOM_VISIBILITIES,
} from '../constants.js';
import { MOVEMENT_STATES, YAW_STEPS } from '../world.js';
import { hasForbiddenChars, stringField } from './common.js';

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------

/** Accepts any case and surrounding spaces; always yields the canonical upper-case code. */
export const roomCodeSchema = stringField('room.codeRequired', 'room.codeInvalid')
  .trim()
  .toUpperCase()
  .min(1, 'room.codeRequired')
  .regex(ROOM_CODE_PATTERN, 'room.codeInvalid');

export const roomNameSchema = stringField('room.nameRequired', 'room.nameInvalid')
  .overwrite((value) => value.replace(/\s+/g, ' '))
  .trim()
  .min(1, 'room.nameRequired')
  .max(ROOM_NAME_MAX_LENGTH, 'room.nameTooLong')
  .refine((value) => !hasForbiddenChars(value), 'room.nameInvalid');

export const roomVisibilitySchema = z.enum(ROOM_VISIBILITIES, { error: 'room.visibility' });

export const roomCapacitySchema = z
  .int({ error: 'room.capacity' })
  .min(ROOM_CAPACITY_MIN, 'room.capacity')
  .max(ROOM_CAPACITY_MAX, 'room.capacity');

/** A new room password. Not trimmed: spaces are part of the password. */
export const roomPasswordSchema = z
  .string({ error: 'room.passwordInvalid' })
  .min(ROOM_PASSWORD_MIN_LENGTH, 'room.passwordTooShort')
  .max(ROOM_PASSWORD_MAX_LENGTH, 'room.passwordTooLong');

/** A password typed to join: only bounded, so the server never hashes huge inputs. */
const joinPasswordSchema = z
  .string({ error: 'room.passwordInvalid' })
  .max(ROOM_PASSWORD_MAX_LENGTH, 'room.passwordWrong');

// ---------------------------------------------------------------------------
// HTTP bodies
// ---------------------------------------------------------------------------

/** POST /rooms. An empty password means "no password". */
export const createRoomSchema = z.strictObject({
  name: roomNameSchema,
  visibility: roomVisibilitySchema.default('public'),
  capacity: roomCapacitySchema.default(ROOM_CAPACITY_DEFAULT),
  password: z.union([z.literal(''), roomPasswordSchema]).optional(),
});

/**
 * PATCH /rooms/:code (host only). `password: null` removes the password; omitting it
 * keeps the current one.
 */
export const updateRoomSchema = z.strictObject({
  name: roomNameSchema.optional(),
  visibility: roomVisibilitySchema.optional(),
  capacity: roomCapacitySchema.optional(),
  password: roomPasswordSchema.nullable().optional(),
});

/** POST /rooms/:code/join and POST /rooms/quick-play. */
export const joinRoomSchema = z.strictObject({
  password: joinPasswordSchema.optional(),
});

export const blockUserSchema = z.strictObject({
  userId: z.uuid({ error: 'field.invalid' }),
});

export type CreateRoomInput = z.input<typeof createRoomSchema>;
export type UpdateRoomInput = z.input<typeof updateRoomSchema>;
export type JoinRoomInput = z.input<typeof joinRoomSchema>;

// ---------------------------------------------------------------------------
// Realtime messages (client → server), validated by the room on every receipt
// ---------------------------------------------------------------------------

const int16 = z.int().min(-32_768).max(32_767);

/** Quantized position (centimetres, capsule centre) + yaw + movement state. */
export const moveMessageSchema = z.strictObject({
  x: int16,
  y: int16,
  z: int16,
  yaw: z
    .int()
    .min(0)
    .max(YAW_STEPS - 1),
  state: z.enum(MOVEMENT_STATES),
});

export const chatMessageSchema = z.strictObject({
  text: z
    .string()
    .max(CHAT_MESSAGE_MAX_LENGTH * 4)
    .overwrite((value) => value.replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(1).max(CHAT_MESSAGE_MAX_LENGTH))
    .refine((value) => !hasForbiddenChars(value)),
});

export const readyMessageSchema = z.strictObject({ ready: z.boolean() });
export const speakingMessageSchema = z.strictObject({ speaking: z.boolean() });
/** Host actions on another player, addressed by Colyseus session id. */
export const targetMessageSchema = z.strictObject({ sessionId: z.string().min(1).max(64) });
export const muteMessageSchema = z.strictObject({
  sessionId: z.string().min(1).max(64),
  muted: z.boolean(),
});

/** Every message type a client may send to a world room. */
export const ROOM_MESSAGES = {
  move: 'move',
  chat: 'chat',
  ready: 'ready',
  speaking: 'speaking',
  kick: 'kick',
  mute: 'mute',
  transferHost: 'transferHost',
} as const;

/** Server → client message types (state changes travel in the schema state instead). */
export const ROOM_EVENTS = {
  chat: 'chat',
  chatHistory: 'chatHistory',
  /** The server rejected a move and reset the player here (quantized like moves). */
  correction: 'correction',
  /** Something the client asked for was refused; carries an error code. */
  error: 'error',
  /** Room name/visibility/capacity/password changed. */
  settings: 'settings',
} as const;

export type MoveMessage = z.infer<typeof moveMessageSchema>;
