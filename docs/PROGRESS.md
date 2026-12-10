# Progress

## Milestone 1: Foundation

Status as of 2026-12-10. "Done" means implemented **and** covered by the tests or
checks listed.

### Done

| Area                | What                                                                                                                                                                                                                                                                                                                                                         | Verified by                                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo            | pnpm workspaces, strict TS, ESLint (type-aware), Prettier, Vitest projects                                                                                                                                                                                                                                                                                   | `pnpm typecheck`, `pnpm lint`, `pnpm build`                                                                                                                           |
| Shared              | zod schemas for every request body, API response types, constants                                                                                                                                                                                                                                                                                            | 83 unit tests (`packages/shared`)                                                                                                                                     |
| Database            | users, sessions, email verification and password reset tokens, profiles, user_settings; Drizzle migration; dev seed                                                                                                                                                                                                                                          | Migration test against real PostgreSQL 16 (5 tests); seed run twice (idempotent)                                                                                      |
| Auth API            | register, login, logout, me, verify-email, resend-verification, forgot-password, reset-password                                                                                                                                                                                                                                                              | Server integration tests against real PostgreSQL                                                                                                                      |
| Auth security       | argon2id; hashed session tokens; 30-day rolling cookie; Origin-check CSRF; JSON-only bodies; rate limits; DB-level uniqueness incl. concurrent registration; forgot-password does not reveal accounts; reset invalidates other sessions                                                                                                                      | Integration tests: duplicates (sequential and concurrent), session expiry, token valid/expired/reused, single-use reset, other sessions revoked, 429s, CSRF 403s, 415 |
| Profiles & settings | GET/PATCH `/profiles/me`, GET `/profiles/:username` (public fields), GET/PATCH `/settings`; OJRO not client-writable                                                                                                                                                                                                                                         | Integration tests incl. rejected `ojroBalance` writes                                                                                                                 |
| Realtime            | Colyseus `world` room on the Fastify server; `onAuth` reads the session cookie; rejects anonymous (401), unverified (403) and foreign-origin (403) joins                                                                                                                                                                                                     | 5 integration tests with the Colyseus SDK                                                                                                                             |
| Email               | Mailer interface; SMTP (Mailpit) and Resend implementations; in-memory mailer for tests                                                                                                                                                                                                                                                                      | Integration tests capture emails; SMTP to Mailpit checked by the E2E test                                                                                             |
| Client screens      | Login, Register (live validation), Verify email, Forgot / Reset password, Main menu (username + server balance), Profile, Settings, 404; protected routes; loading/error/retry states; en + sq                                                                                                                                                               | 17 component tests for the four auth forms; E2E covers register, verify, login, main menu                                                                             |
| 3D plaza            | Ground, sky, shadows, fountain, lamps, trees, six landmark placeholders with signs; capsule character (WASD, Shift, Space) with Rapier character controller; third-person camera with collision and wheel zoom; pointer lock; pause menu; graphics quality and mouse sensitivity from saved settings; reduced motion disables camera sway; respawn if fallen | E2E: canvas renders and reports its first frame. A one-off headless run (not committed) walked the character into the fountain and showed it stopped by the collider  |

Test totals at the end of the milestone: **156 Vitest tests** (shared 83, db 5,
server 51, client 17) and **1 Playwright test**, all passing.

### Deferred (by design: Milestone 2 or later)

- Live multiplayer: the client does not join the Colyseus room yet, and the room
  has no state schema or player sync.
- Rooms, chat, voice, friends.
- Zone interiors and minigames (pub darts, poker, bowling, billiards, arcade,
  childhood games). The signs say "Opening soon", nothing links to a minigame, and
  `MINIGAMES` is empty.
- Any OJRO earning or spending. The balance is read-only and server-owned.
- Audio. Volume settings are stored and validated by the API but hidden in the UI
  until there is sound, so no control does nothing.
- Avatar customization (`avatar_config` exists as JSON, unused).
- Account deletion, email change, password change while signed in.

### Known issues and assumptions

- **docs/SPEC.md was not in the repository.** Everything was built from the
  Milestone 1 brief. Decisions that the spec may settle differently:
  - `OJRO_STARTING_BALANCE = 1000` is an assumption (`packages/shared/src/constants.ts`).
  - Usernames are 3–20 characters, start with a letter, use `[A-Za-z0-9_]`, and a
    few names are reserved.
  - Passwords are 8–128 characters and may not be the same as the username, the
    email, or the email's local part.
- **Docker was not available on the development machine**, so `docker compose up`
  itself was not run. The same PostgreSQL 16 and Mailpit versions were run through
  `pnpm services:local` (embedded PostgreSQL binaries and the Mailpit binary).
  `docker-compose.yml` uses the official images with matching settings.
- **Rate limits use an in-memory store.** They reset on restart and are not shared
  across server instances. Use a Redis store before scaling out.
- **Not tested in a real (headed) browser:**
  - Esc → pause menu. Headless Chromium does not release pointer lock on a
    synthetic Esc. The pause menu listens for `pointerlockchange`, which is the
    standard behaviour, but this was not exercised.
  - Switching graphics quality in-world. It rebuilds the canvas and keeps the
    player's position.
  - The 60 fps target, checked on real hardware.
- **Resend mailer** is implemented against the official SDK but was not sent
  through the live Resend API (no key available).
- **Albanian translations** (`apps/client/src/i18n/sq.ts`) were written without a
  native-speaker review.
- The `/play` chunk is ~3.3 MB (1.1 MB gzipped), mostly three.js and Rapier's
  inlined WASM. It loads only when entering the world.
- Library deprecation warnings in the console (three.js `Clock`, Rapier init
  parameters) come from dependencies, not this code.
