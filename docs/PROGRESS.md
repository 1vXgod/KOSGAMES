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

## Maintenance: Windows on ARM64 support (2026-12-10)

Development moved to a Windows 11 ARM64 laptop (ARM64 Node 24, no Docker, no C++
toolchain). Changes on branch `chore/windows-arm64-support`:

- **Password hashing:** `argon2` (no win32-arm64 prebuild) replaced by
  `@node-rs/argon2` 2.2.2 with the same argon2id v1.3 parameters (m=64 MiB, t=3,
  p=4, 32-byte output). `needsRehash` is now done by parsing the PHC string.
  `apps/server/test/password.test.ts` checks that hashes from the reference C
  implementation (the code the old package wrapped, generated with argon2-cffi)
  still verify. The seed uses the same parameters.
- **Test database:** `embedded-postgres` is now an optional dependency and is
  only loaded when `TEST_DATABASE_URL` is unset. The test helper also reads
  `TEST_DATABASE_URL` from the root `.env`. On platforms without embedded binaries,
  `pnpm test` and `pnpm services:local` stop with a message pointing to the README.
- **Vitest:** the server's `globalSetup` runs in Vitest's `__vitest__`
  environment, which ignored the `@kosgames/source` condition. That only worked
  before because `dist/` had been built. The condition is now set for that environment.
- **README:** a "Windows on ARM64" section explains how to use Neon for
  `DATABASE_URL` and `TEST_DATABASE_URL`.

- **Server test databases:** each test context now creates its own database and
  migrates it, instead of cloning a migrated template. Neon accepts
  `CREATE DATABASE … TEMPLATE`, but measured clones took 0.5–31 s each, and parallel
  clones blocked one another (PostgreSQL refuses to copy a template that another
  session is using). Four parallel clones took 52 s, which caused timeouts and
  "source database is being accessed by other users" errors. Create + migrate takes
  about 3 s every time.

Verified on the ARM64 machine against Neon (direct connections, separate test
branch): `pnpm install`, `pnpm db:migrate`, `pnpm typecheck`, `pnpm lint`, and
`pnpm test` with **161 Vitest tests** (shared 83, db 5, server 56, client 17),
passing three runs in a row in about 19 s.
`pnpm test:e2e` passes as well (1 test, about 43 s), using Mailpit v1.34.1
(`windows-arm64` build) and the Playwright headless Chromium.

## Milestone 2: Multiplayer (branch `milestone-2`)

Status as of 2026-12-10. "Done" means implemented **and** covered by the listed checks.

### Done

| Area                       | What                                                                                                                                                                                                                                                                                                                           | Verified by                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Schema                     | `rooms` (5-char unambiguous code, unique among open rooms, capacity 2–20 check, argon2 password), `room_members`, `room_bans`, `user_blocks`, `user_settings.voice_open_mic`                                                                                                                                                   | Migration test on real PostgreSQL; shared schema tests                                                                  |
| Room API                   | list, create, get, host-only edit, join by code (password, ban, verification, capacity), quick play, voice token, blocks                                                                                                                                                                                                       | Server integration tests (`apps/server/test/rooms.test.ts`, real Postgres)                                              |
| Capacity under concurrency | Seats reserved through Colyseus's matchmaker; a full room returns 409 `ROOM_FULL`                                                                                                                                                                                                                                              | Test: 7 parallel joins into a 3-seat room → exactly 3 succeed, 4 get 409                                                |
| Host controls              | kick (10-min ban), mute (chat + voice), transfer, edit settings; host migration to the longest-present player                                                                                                                                                                                                                  | Room tests for each, incl. non-host attempts rejected                                                                   |
| Persistence                | Live room disposed 5 min after empty, reopened by code; closed after 24 h idle (hourly job)                                                                                                                                                                                                                                    | Room tests with shortened timings                                                                                       |
| Movement                   | 20 Hz client-predicted, quantized (int16 cm / uint16 yaw / uint8 state), only sent on change; server distance budget, jump height, bounds; corrections + offender logging; 100 ms interpolation; dev `?netsim=LAT,LOSS`                                                                                                        | Movement unit tests, room tests (speed hack / teleport corrected), client interpolation tests, e2e sees remote movement |
| Reconnection               | 60 s window, host and position held, auto-reconnect on drop, restore on reload via token in `sessionStorage`; chat history resent on reconnect; "Reconnecting… / Reconnected / Couldn't reconnect — rejoin?" UI                                                                                                                | Room tests (restore within window, removal + host migration after); e2e reload test                                     |
| Chat                       | Enter/Enter/Esc, name + time, system messages, 300 chars, trimmed, 5 per 5 s, rendered as text, last 50 kept, muted can't send, block filter on the server                                                                                                                                                                     | Room tests; e2e chat both ways incl. `<b>` shown literally                                                              |
| Voice                      | LiveKit tokens (mic-only, 10 min, no publish when muted), host mute enforced via LiveKit server API, proximity (3 m full → 25 m silent) with Web Audio panning, push-to-talk V / open mic setting, speaking indicator synced, per-player volume/mute, blocked users unsubscribed; "unavailable" when LiveKit is not configured | Token tests; proximity unit tests; e2e voice smoke (no-LiveKit path)                                                    |
| Client UI                  | Play → Quick play / Join by code / Create / Room browser; unverified users get the solo plaza + "verify your email" message; HUD on the edges only (room code + copy invite link, count, chat, voice), Tab player list, password prompt, loading/error states; en + sq                                                         | Typecheck (sq must cover every key), e2e                                                                                |
| Load test                  | `pnpm loadtest`                                                                                                                                                                                                                                                                                                                | Results below                                                                                                           |

Tests: **219 Vitest** (shared 94, db 7, server 93, client 25) and **3 Playwright**
(onboarding, two-player, voice smoke).

### Load test results

Load test (120s per phase, 20 Hz movement, win32/arm64, Node v24.22.0)

| Bots | Rooms | Connected | Patch mean / p95 / max (ms) | Patches/s | Event-loop p99 (ms) | Server CPU | Peak RSS / heap (MB) | Per client down / up (kbit/s) | Corrections |
| ---- | ----- | --------- | --------------------------- | --------- | ------------------- | ---------- | -------------------- | ----------------------------- | ----------- |
| 20   | 1     | 20        | 0.896 / 1.356 / 4.84        | 16.5      | 24.36               | 3.2%       | 137 / 45             | 29.0 / 5.5                    | 1           |
| 40   | 2     | 40        | 0.492 / 1.021 / 4.40        | 49.6      | 24.51               | 4.4%       | 140 / 47             | 29.0 / 5.5                    | 0           |

Patch time is the cost of one `broadcastPatch` (one 20 Hz tick) per room. CPU is
the server process only (bots run in a child process), as a share of one core.
Patches/s is below 20 per room because of Windows timer granularity (the 40-bot
phase also counts the emptied 20-bot room, still alive until its 5-min dispose).
Presence was in-memory (no `TEST_REDIS_URL`); database was Neon.

### E2E on this laptop

Playwright's bundled Chromium is x64-only on Windows and runs emulated on ARM64;
two software-rendered 3D pages then starve each other (frozen renderers, dropped
sockets). With the native Edge (`E2E_CHANNEL=msedge pnpm test:e2e`) each test
passes (two-player 1.5–2 min, voice 45 s, onboarding 20–40 s). Full-suite runs here
were still intermittently red because the laptop's connection to Neon dropped
(`ECONNRESET`, DNS `ENOTFOUND` for the Neon host in the server log) — not an app
error, but expect flakes until the PC with local PostgreSQL runs them.

Bugs the e2e found and fixed: chat history was not resent on reconnect, and the
client registered message handlers after an extra HTTP call on the reload path.

### Deferred

- Friends system, emotes, music, pub, character customization (Milestone 3).
  Invites are "Copy invite link" only.
- ~~Redis-backed test run~~ done 2026-12-11: `pnpm test` runs against Upstash (one
  database shared with dev; every test file uses its own `kos-test:` prefix, deleted
  afterwards; Colyseus keys are prefixed too). Two full runs in a row passed (220 tests).
  Running against real Redis exposed a race, now fixed: an empty room's dispose timer
  could fire while a client was still inside `onJoin`.
- Real LiveKit run: LiveKit Cloud is configured, but on 2026-12-11 it rejected the
  API key/secret pair (`invalid token`). Until that is fixed, voice shows "unavailable", so publishing,
  hearing a remote track and server-side mute in LiveKit are only covered by code
  and token tests. The voice smoke test checks them automatically once `LIVEKIT_URL`
  is set.

### Known issues

- A handful of movement corrections per minute in the load test (bots sending on
  Windows timers, ~15 ms granularity, occasionally bunch up). Real clients send from
  the render loop.
- Room rendering is throttled to 10 fps behind the intro/pause menus (saves CPU).

### Manual tests still to do (headed browser)

- Two real browsers with microphones: hear each other, panning by position,
  fade-out with distance, push-to-talk and open mic, host mute silences in LiveKit.
- Pull the network cable for ~10 s: "Reconnecting…" then "Reconnected".
- Copy invite link in a browser with clipboard permission prompts.
