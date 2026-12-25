# AGENTS.md

Scope: `api/src/common/guards/` - authentication/authorization guards.

**Current reality:** the only file, `permissions.guard.ts`, is empty. No
guard is registered anywhere except `ThrottlerGuard` in `app.module.ts`.
Auth (JWT strategy + guard + `@Roles`/`@CurrentUser`) is Task 4 and belongs
in `modules/auth/` per feature-module discipline; a guard earns a place here
only when it is genuinely cross-module.

## Rules

- Guards decide allow/deny only: return boolean (or the `super.canActivate`
  result) or throw `DomainException` with a stable `code` (mapped to the
  standard error body by `AllExceptionsFilter`). Never shape
  responses, never transform data, never do validation (pipes) or business
  logic (services), never query Prisma for business state.
- Never instantiate a guard with `new`. Let Nest construct it (listed as a
  provider, referenced by class in `@UseGuards(...)`, or registered via
  `APP_GUARD`) so DI - here `Reflector` injection - works.
- Metadata from decorators (`../decorators/AGENTS.md`): handler beats class
  via `getAllAndOverride`.
- New guard = new cross-module concern only. Feature-specific checks belong
  in the module.

## Gotchas

- Registering an auth guard today breaks the app: no `'jwt'` Passport
  strategy exists, so every non-public route would fail authentication. Wire
  guard + strategy + registration only in the same change (Task 4) - never
  as a preparatory step.
- Adding a guard file wires nothing: register globally (`APP_GUARD` in
  `app.module.ts`) or apply with `@UseGuards`.
- `@Public()` will affect the future auth guard once Task 4 wires it; it
  does not disable throttling
  (`@Throttle`/`@SkipThrottle` from `@nestjs/throttler` control that, and the
  global `ThrottlerGuard` runs regardless).

## Reference

- Parent: `../AGENTS.md`. Global NestJS rules: `../../../AGENTS.md`.
