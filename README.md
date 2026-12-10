# KOSGAMES

An online multiplayer 3D social gaming platform: a plaza with a pub, Skender Poly,
bowling, billiards, an arcade and a childhood-games playground, with OJRO as the
in-game currency.

This repository is at **Milestone 1 (Foundation)**: accounts, profiles, settings,
and a single-player 3D plaza. Live multiplayer, rooms, chat and voice come in
Milestone 2. See [docs/PROGRESS.md](docs/PROGRESS.md) for what is done, what is
deferred and the known issues.

## Quick start

Requirements: Node.js ≥ 22.22, pnpm 12 (`npm i -g pnpm@12` or `corepack enable`),
and Docker for PostgreSQL and Mailpit.

```sh
cp .env.example .env
pnpm install
docker compose up -d   # PostgreSQL 16 on :5432, Mailpit on :1025 (SMTP) and :8025 (inbox)
pnpm db:migrate
pnpm db:seed           # optional: demo accounts, see below
pnpm dev               # API on http://127.0.0.1:3001, client on http://localhost:5173
```

Open http://localhost:5173 and create an account. The verification email goes to
Mailpit: open http://localhost:8025 and click the link.

**Without Docker:** `pnpm services:local` starts the same services from local
binaries: an embedded PostgreSQL 16 (data in `.local/postgres`) and Mailpit, if
`.local/bin/mailpit(.exe)` exists. Download Mailpit from
https://github.com/axllent/mailpit/releases and put the binary there. Leave it
running in its own terminal.

### Windows on ARM64 (Neon instead of local PostgreSQL)

embedded-postgres has no Windows ARM64 binaries, so `pnpm services:local` and the
automatic test database do not work there. Docker is optional. Use a hosted
PostgreSQL 16 database such as [Neon](https://neon.tech) (the free tier is enough)
and keep the ARM64 build of Node:

1. Create a Neon project with PostgreSQL 16. Create a second branch (e.g. `test`)
   so tests never touch your development data.
2. For each branch, copy the **direct** connection string from the Neon console
   (turn off "Connection pooling", so the host has no `-pooler` suffix). Tests run
   `CREATE DATABASE` and `DROP DATABASE … WITH (FORCE)`, and these need a direct
   connection. Use the project's owner role: on Neon it has `CREATEDB`.
3. Put both in `.env`:

   ```sh
   DATABASE_URL=postgresql://<role>:<password>@<endpoint>.<region>.aws.neon.tech/kosgames?sslmode=verify-full
   TEST_DATABASE_URL=postgresql://<role>:<password>@<test-endpoint>.<region>.aws.neon.tech/neondb?sslmode=verify-full
   ```

   `DATABASE_URL` points at the database the app uses (create `kosgames` in the
   console, or use `neondb`). `TEST_DATABASE_URL` is only an admin connection: each
   test file creates and drops its own `kosgames_test_*` database on that branch.
   Write the values as plain URLs (optionally in double quotes), without the
   angle brackets. `sslmode=verify-full` is what `pg` already does for `require`;
   spelling it out silences pg's SSL-mode warning.

4. Run `pnpm db:migrate`, then `pnpm test`. The test helper reads
   `TEST_DATABASE_URL` from `.env` (or the environment), and when it is set,
   embedded-postgres is never loaded. Tests are slower than against a local
   server because every query makes a network round trip.

For email, Mailpit publishes `mailpit-windows-arm64.zip`: put `mailpit.exe` in
`.local/bin/` and run it with `.local/bin/mailpit.exe --smtp 127.0.0.1:1025 --listen 127.0.0.1:8025`.
(`pnpm services:local` exits on this platform, because it starts embedded PostgreSQL
first.) Then `pnpm test:e2e` works as on any other machine.

**Demo accounts** (development only; the seed refuses to run in production):
`demo` / `kosgames-demo` and `mira` / `kosgames-demo`. Both are already verified.

## Scripts

| Command               | What it does                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------------- |
| `pnpm dev`            | Starts the API (tsx watch) and the Vite client together                                      |
| `pnpm build`          | Builds every package (type-checks, then emits to `dist/`)                                    |
| `pnpm test`           | Runs all Vitest suites: shared schemas, DB migrations, server integration, client components |
| `pnpm test:e2e`       | Runs the Playwright browser test (needs PostgreSQL and Mailpit running and migrated)         |
| `pnpm typecheck`      | Runs `tsc --noEmit` on every package                                                         |
| `pnpm lint`           | Runs ESLint (type-aware) on the whole repo                                                   |
| `pnpm format`         | Formats the repo with Prettier                                                               |
| `pnpm db:generate`    | Generates a new Drizzle migration from `packages/db/src/schema.ts`                           |
| `pnpm db:migrate`     | Applies the migrations to `DATABASE_URL`                                                     |
| `pnpm db:seed`        | Creates the demo accounts (idempotent)                                                       |
| `pnpm services:local` | Starts PostgreSQL and Mailpit without Docker                                                 |

`pnpm test` needs no running services. Database tests use `TEST_DATABASE_URL` if
it is set; otherwise they start a throwaway embedded PostgreSQL 16. Each test context
gets its own freshly created and migrated database.

For the first E2E run, install the browser with `pnpm exec playwright install chromium`.
Playwright starts the API and the client itself unless they are already running.

## Environment variables

Server and database scripts read `.env` at the repo root; see
[.env.example](.env.example) for the full list.

| Variable            | Default / example                                      | Purpose                                                                    |
| ------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------- |
| `NODE_ENV`          | `development`                                          | `production` turns on secure cookies and stricter defaults                 |
| `HOST`, `PORT`      | `127.0.0.1`, `3001`                                    | API listen address                                                         |
| `APP_URL`           | `http://localhost:5173`                                | Client URL used in email links                                             |
| `ALLOWED_ORIGINS`   | `http://localhost:5173`                                | Comma-separated origins allowed for state-changing requests and WebSockets |
| `COOKIE_SECURE`     | `true` in production                                   | Sets `Secure` and the `__Host-` cookie prefix                              |
| `TRUST_PROXY`       | `false`                                                | `true` or a list of proxy IPs, so rate limits see real client IPs          |
| `LOG_LEVEL`         | `info`                                                 | Pino log level                                                             |
| `DATABASE_URL`      | `postgres://kosgames:kosgames@localhost:5432/kosgames` | PostgreSQL connection                                                      |
| `TEST_DATABASE_URL` | unset                                                  | Optional server URL (with CREATEDB) for integration tests                  |
| `MAIL_TRANSPORT`    | `smtp`                                                 | `smtp` (Mailpit or any SMTP server) or `resend`                            |
| `MAIL_FROM`         | `KOSGAMES <no-reply@kosgames.local>`                   | Sender address                                                             |
| `SMTP_HOST` …       | `127.0.0.1:1025`                                       | SMTP settings (`SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`)   |
| `RESEND_API_KEY`    | unset                                                  | Required when `MAIL_TRANSPORT=resend`                                      |
| `MAILPIT_URL`       | `http://localhost:8025`                                | Used by the E2E test to read emails                                        |

The client has optional settings in [apps/client/.env.example](apps/client/.env.example):
`VITE_API_URL` (default `/api`) and `API_PROXY_TARGET` for the dev proxy.

## Architecture

```
apps/
  client/    Vite + React 19 + React Router + Zustand; React Three Fiber, drei, Rapier
  server/    Fastify 5 (REST) + Colyseus 0.18 (WebSocket rooms) on one HTTP server
packages/
  shared/    zod schemas, API types and constants shared by client and server (zod only)
  db/        Drizzle ORM schema, generated SQL migrations, typed client, test tooling
e2e/         Playwright tests
```

- **TypeScript everywhere** (strict, `noUncheckedIndexedAccess`). Workspace packages
  export their TypeScript source through a custom `@kosgames/source` condition, so
  dev, tests and type-checking need no prior build. `dist/` is used in production.
- **Validation:** every request body goes through the shared zod schemas. The
  client uses the same schemas for live form validation, so messages always match.
- **Database:** PostgreSQL 16 through Drizzle. Migrations are generated by
  drizzle-kit and never edited by hand. Uniqueness lives in the database:
  `users.email` is stored lowercased with a unique index, and usernames are unique
  on `lower(username)`. Duplicate accounts are impossible even under concurrent
  registration; the losing transaction gets a 409.
- **Sessions:** a random 256-bit token sits in an httpOnly cookie
  (`SameSite=Lax`, `Secure` + `__Host-` prefix in production). Only its SHA-256
  hash is stored. Sessions last 30 days, rolling, and are refreshed at most every
  5 minutes. Logout deletes the row. A password reset deletes every other session
  of the user.
- **Passwords:** argon2id (64 MiB, t=3, p=4), rehashed on login when the
  parameters change. Unknown users still get a dummy verification, so timing
  doesn't reveal which accounts exist. Passwords and hashes are never logged or
  returned.
- **CSRF:** state-changing requests (anything but GET/HEAD/OPTIONS) must carry an
  `Origin` (or, failing that, a `Referer`) in `ALLOWED_ORIGINS`; otherwise they get
  403 `CSRF_REJECTED`. Bodies must be `application/json` (no form posts), and the
  cookie is `SameSite=Lax`. WebSocket upgrades are checked the same way.
- **Rate limits** (per IP): login 10/15 min, register 10/h, forgot-password 5/h,
  resend-verification 3/15 min. 429 responses include `retryAfterSeconds`.
- **Email:** a `Mailer` interface with SMTP (nodemailer) and Resend
  implementations, chosen by `MAIL_TRANSPORT`. Tests use an in-memory mailer that
  captures messages. Emails are sent in the background, so response times don't
  reveal whether an account exists.
- **Email verification policy:** unverified users can log in, edit their profile
  and settings, and walk the single-player plaza (with a reminder banner). Joining
  the multiplayer world room requires a verified email; the server enforces this
  in Colyseus `onAuth`. Completing a password reset also verifies the email, since
  it proves control of the inbox.
- **Realtime:** Colyseus shares the Fastify HTTP server. Its matchmaking route
  (`POST /matchmake/:method/:room`) is a Fastify route, and the static `onAuth`
  of the `world` room reads the session cookie and rejects anonymous (401) and
  unverified (403) joins. The room holds no game state yet.
- **OJRO:** `profiles.ojro_balance` (bigint, never negative, default
  `OJRO_STARTING_BALANCE`). No endpoint accepts it as input; it changes only
  server-side, in later milestones.
- **Client:** route guards redirect anonymous users to `/login?next=…`. The 3D
  world is a lazily loaded chunk (`/play`), so the menus never download three.js.
  The UI ships in English and Albanian (`sq`).
- **3D plaza:** a kinematic capsule driven by Rapier's character controller
  (slopes, steps, snap-to-ground), a third-person camera that ray-casts against
  the scenery to avoid clipping, and pointer lock. Esc opens the pause menu.
  Graphics quality toggles shadows and pixel ratio. Zones are declared in
  `apps/client/src/world/zones/registry.ts`, and minigames will register in
  `apps/client/src/world/minigames/`.

## API

| Method & path                    | Auth | Notes                                                            |
| -------------------------------- | ---- | ---------------------------------------------------------------- |
| `POST /auth/register`            | –    | 201 + session cookie; sends a verification email                 |
| `POST /auth/login`               | –    | Email or username + password                                     |
| `POST /auth/logout`              | –    | 204; deletes the session                                         |
| `GET /auth/me`                   | yes  | Current user                                                     |
| `POST /auth/verify-email`        | –    | `{ token }`; single use, 24 h                                    |
| `POST /auth/resend-verification` | yes  | 202; replaces the previous link                                  |
| `POST /auth/forgot-password`     | –    | 202 whether or not the email exists                              |
| `POST /auth/reset-password`      | –    | `{ token, password }`; single use, 1 h; signs out other sessions |
| `GET/PATCH /profiles/me`         | yes  | Display name, bio (and read-only balance)                        |
| `GET /profiles/:username`        | –    | Public fields only                                               |
| `GET/PATCH /settings`            | yes  | Graphics, sensitivity, reduced motion, language, volumes         |
| `GET /health`                    | –    | Liveness                                                         |

Errors share one shape: `{ "error": { "code", "message", "fields?", "retryAfterSeconds?" } }`.
