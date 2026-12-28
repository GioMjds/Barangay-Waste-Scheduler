# Barangay Waste Scheduler

Keeps barangay waste pickup predictable: officials manage repeating schedules, collectors confirm pickups, and residents check the next pickup without an account.

## Status

| Area                                           | State                      |
| ---------------------------------------------- | -------------------------- |
| API: auth, rules, pickups, reports, jobs, push | Built (plan Tasks 1–8)     |
| Web: resident and staff screens, PWA           | Not yet built (Tasks 9–11) |
| Route library                                  | Phase 2                    |

## Features (Phase 1)

- Repeating schedule rules per street or purok, generated 28 days ahead
- Move or cancel pickups, with a reason residents can see
- Pickup states: scheduled, collected, missed, cancelled, unconfirmed
- Reminders to officials and alerts for unconfirmed pickups
- Public schedule and missed-pickup reports, no resident accounts

## Stack

pnpm workspaces · TypeScript · NestJS (ESM) · Prisma 8 · PostgreSQL · Vite + React (React Compiler) · Tailwind CSS · Vitest · Playwright

## Setup (Windows, PowerShell)

Requires Node 22.22.3+, 24.15+ or 26+, pnpm and Docker Desktop.

> Verify these commands on a fresh clone before publishing. Script names come from your `package.json`, which these docs were not checked against.

```powershell
pnpm install
Copy-Item .env.example .env        # fill in the values below
docker compose up -d
pnpm --filter api exec prisma contract emit
pnpm --filter api exec prisma db init --db "<DATABASE_URL>"
# run your seed script: apps/api/prisma/seed.ts
pnpm --filter api start:dev        # http://localhost:3001
pnpm --filter web dev              # http://localhost:3000
```

## Environment variables

| Variable                                                 | Used for                                                   |
| -------------------------------------------------------- | ---------------------------------------------------------- |
| `DATABASE_URL`                                           | Development database                                       |
| `E2E_DATABASE_URL`                                       | Separate test database, required by env validation         |
| `JWT_SECRET`                                             | At least 32 characters                                     |
| `NODE_ENV`                                               | `production` turns on secure cookies                       |
| `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web push. Generate with `npx web-push generate-vapid-keys` |
| `VITE_VAPID_PUBLIC_KEY`                                  | Proposed, for the web app (public key only)                |

## Tests

```powershell
pnpm --filter api test        # unit
pnpm --filter api test:e2e    # HTTP
```

## Known limitations

- Staff accounts are created by the seed script. There is no user management or password reset.
- Push is sent at most once. The in-app overdue list is the fallback.
- On iPhone, push works only after the app is added to the Home Screen.
- Scheduled jobs run inside the API process, so the host must stay awake.

## Documentation

| File                                                              | Contents                            |
| ----------------------------------------------------------------- | ----------------------------------- |
| [00-design.md](docs/00-design.md)                                 | Intent, scope, design choices       |
| [01-implementation-plan.md](docs/01-implementation-plan.md)       | Phase 1 tasks and build notes       |
| [02-requirements.md](docs/02-requirements.md)                     | Roles, requirements, open decisions |
| [03-user-flows.md](docs/03-user-flows.md)                         | Screens and prototype flows         |
| [04-phase1-completion-plan.md](docs/04-phase1-completion-plan.md) | What is left to ship Phase 1        |
| [05-architecture.md](docs/05-architecture.md)                     | System, data, jobs, API, deployment |
| [06-phase2-route-library.md](docs/06-phase2-route-library.md)     | Phase 2 requirements draft          |
