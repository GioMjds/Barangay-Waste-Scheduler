# AGENTS.md

Scope: `api/src/` - bootstrap and module wiring.

## Entry points

- `main.ts` - creates the app (`NestFactory.create<NestNodeApplication>(AppModule, new NodeAdapter({ trustProxy: parseTrustProxy(process.env.TRUST_PROXY) }))`, top-level
  `await bootstrap()`):
  - global prefix `api` with `GET health/live` and `GET health/ready`
    excluded, URI versioning, default version `1`
  - `StandardSchemaValidationPipe` as the global validation pipe
    (`app.useGlobalPipes(...)`; it only validates parameters that pass
    `{ schema }`)
  - CORS (origins from the `CORS_ORIGINS` allowlist, credentials on), helmet, cookie-parser
    (library middleware via `app.use(...)`)
  - reads `PORT` via `app.get(ConfigService)` (schema default 4000) and
    listens once; the bootstrap `Logger('Bootstrap')` line is the only log here
- `app.module.ts` - root module, the only place `forRoot()` infrastructure is
  registered:
  - `ConfigModule.forRoot({ isGlobal: true, validate: validateEnv, cache: true })`
  - `ThrottlerModule` (60 requests/minute) plus one global `APP_GUARD`:
    `ThrottlerGuard`. No auth guard is registered today — there is no
    `JwtAuthGuard`, `PermissionsGuard`, or Passport strategy yet (Task 4 adds
    them inside `modules/auth/` in the same change that registers them;
    `@Public()` in `common/decorators/public.decorator.ts` is metadata only)
  - `EventEmitterModule.forRoot()`, `ScheduleModule.forRoot()` (@nestjs/schedule —
    cron infra; not the feature module), `IdempotencyModule.forRoot({ allowInMemoryStorage: true })`
    (registered, not yet used by any handler - do not register a second instance)
  - imports `PrismaModule` (global), `HealthModule`, and the empty feature
    stubs `AuthModule`, `StreetsModule`, `PickupsModule`, `PublicModule`,
    `ReportsModule`, `NotificationsModule` from `modules/<feature>/`. There is
    no schedule module — its stub triad was deleted; schedule date helpers are
    plain files in `common/utils/schedule.ts` and register nothing
  - applies `LoggerMiddleware` to `'{*splat}'` via `NestModule.configure`

## Folder map

- `common/` - cross-cutting Nest primitives (not a module itself). Actual code
  today: `decorators/public.decorator.ts`, `exceptions/domain.exception.ts`,
  `filters/all-exceptions.filter.ts`, `guards/permissions.guard.ts` (empty),
  `middleware/logger.middleware.ts`, `utils/unique-violation.ts`.
  `pagination/`, `schemas/`, `swagger/`, `types/` contain only an `AGENTS.md`
  placeholder — no code yet.
- `config/` - `env.config.ts` (Zod `envSchema` + `validateEnv`).
- `database/` - global Prisma module/service.
- `health/` - Terminus health endpoints; lives at `src/` level, not in
  `modules/`, because it is infrastructure, not a feature.
- `integrations/` - placeholder `AGENTS.md` only; no third-party adapters exist
  yet. Create one only when a task needs it.
- `modules/` - feature modules, one folder per business capability
  (`auth/`, `streets/`, `pickups/`, `public/`, `reports/`,
  `notifications/`), each an empty `<name>.module/controller/service` triad.
  Pure helpers shared by 2+ modules live in `common/utils/` (e.g.
  `common/utils/schedule.ts`); single-feature helpers colocate here; there
  is no `shared/` folder and no `modules/schedule/`.

## Rules

- New feature module: register it in `app.module.ts` imports. Nothing is
  picked up by folder scanning.
- Global middleware goes through `NestModule.configure` here. Library
  middleware (helmet, cookie-parser) stays as `app.use(...)` in `main.ts`;
  never mix the two places for one concern.
- Register `APP_GUARD`/`APP_PIPE`/`APP_FILTER`/`APP_INTERCEPTOR` tokens here
  only, and only for genuinely app-wide behavior. The only global guard today
  is `ThrottlerGuard`; the global pipe is set in `main.ts`, not here - do not
  register `StandardSchemaValidationPipe` in both.
- No `JwtAuthGuard` exists yet. When Task 4 creates one (with its Passport
  strategy) inside `modules/auth/`, wire strategy + guard registration in
  that same change — registering a guard with no strategy breaks every
  non-public route.
- This folder is wiring only: no business logic, controllers or providers
  beyond bootstrap and the root module.

## Gotchas

- `CORS_ORIGIN` is read in `main.ts` via `config.get<string>('CORS_ORIGIN')`
  but is not in `envSchema` yet, so it resolves `undefined` (add it to
  `env.config.ts` in the change that needs a fixed origin); CORS is browser
  policy, never authz.
- Health routes are the only prefix/version escapees: excluded from `api`
  and `VERSION_NEUTRAL`, so they answer at `/health/live` and `/health/ready`.
  Changing the exclusion in `main.ts` without the controller (or vice versa)
  silently moves them.

## Reference

- Global NestJS rules: `../AGENTS.md`.
