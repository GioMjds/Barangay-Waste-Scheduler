# AGENTS.md

Scope: `api/src/common/` - reusable, cross-cutting Nest primitives shared by all modules.

## Layout (verified against code)

- `decorators/` - `Public()` only (`public.decorator.ts`, `IS_PUBLIC_KEY`
  metadata). No param decorators (`@ClientIp()`, etc.) exist yet — add them
  here in the task that first needs them. See `decorators/AGENTS.md`.
- `guards/` - `permissions.guard.ts` only, and it is **empty**. No
  `JwtAuthGuard`/`PermissionsGuard` exists; Task 4 creates auth inside
  `modules/auth/`. See `guards/AGENTS.md`.
- `middleware/` - `LoggerMiddleware`: one HTTP line per request plus an
  `x-request-id` header. See `middleware/AGENTS.md`.
- `exceptions/` - `DomainException` (stable business `code` + HTTP status).
- `filters/` - `AllExceptionsFilter`, the global `APP_FILTER` mapping every
  error to `{ statusCode, code, message, details? }`.
- `utils/` - pure helpers shared by 2+ modules: `unique-violation.ts` and
  `schedule.ts` (Manila date math, Task 3). See `utils/AGENTS.md`.
- No `pipes/`, `time/`, `errors/`, `interceptors/` folders exist. Validation
  is the global `StandardSchemaValidationPipe` from `main.ts` (no custom
  pipe). **Date/time math lives in `utils/schedule.ts`** (pure, shared by
  pickups/public/notifications; no `common/time/` folder, no ad-hoc `Date`
  arithmetic in modules). Single-feature pure logic still colocates in its
  owning module.
- `pagination/`, `schemas/`, `swagger/`, `types/` - `AGENTS.md` placeholders
  only, no code yet. Treat them as future guidance, not current layout.

## Rules

- Keep it feature-agnostic: no business rules, no Prisma queries.
- Never import from `modules/` or `integrations/` here - runtime or type-only.
  There is no shared auth/user type to import, and inventing one to justify a
  reverse import is forbidden; shapes owned by a feature stay with that
  feature (see `types/AGENTS.md`).
- This folder is **not a `@Module`**: classes are picked up only when a owning
  module lists them as providers, references them in `@UseGuards` /
  `@UseInterceptors` / `@UseFilters`, registers an `APP_*` token, or applies
  them in `configure()`. Defining a class here wires nothing.
- Import by full path with the `.js` suffix, e.g.
  `../exceptions/domain.exception.js`; no barrel (`index.ts`) files.
- One primitive per file; name the file after the export.
- `ExecutionContext` / `switchToHttp()` belong only in guards, decorators,
  interceptors and filters in this folder. Nothing here may read validated
  input (pipes do that); `request.user` access arrives with Task 4's auth
  decorator/guard in `modules/auth/` — do not invent it here.

## Gotchas

- The throttling guard is not here: `ThrottlerGuard` is the (only) global
  `APP_GUARD` in `app.module.ts`, tuned per-route with `@Throttle` /
  `@SkipThrottle` from `@nestjs/throttler`.
- Validation is `main.ts`'s global `StandardSchemaValidationPipe`; there is
  no custom Zod pipe in this folder.
- Add an `interceptors/` folder only when a second module needs the same
  interceptor.

## Reference

- Global NestJS rules: `../../AGENTS.md`.
