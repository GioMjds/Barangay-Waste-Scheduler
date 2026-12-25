# AGENTS.md

Scope: `api/src/common/decorators/` - reusable custom decorators.

**Current reality:** only `public.decorator.ts` (`@Public()`) exists. The
param-decorator rules below are guidance for the first param decorator a task
adds (e.g. `@ClientIp()` in Task 7) — none exist yet; do not cite them as
existing code.

## Rules

- `@Public()`: only for genuinely unauthenticated routes. It sets metadata
  only - it disables nothing by itself today because `JwtAuthGuard` is not
  registered, and it never disables throttling. Still apply it to every open
  route so the route stays correct if auth is wired later; never present it
  as the security mechanism for a route.
- Param decorators (none exist yet; for the first one added):
  `createParamDecorator((_data, ctx) => ...)` with
  `ctx.switchToHttp().getRequest<...>()` using Node types from
  `@nestjs/platform-node`. HTTP-only - they throw in WebSocket/RPC contexts,
  so never reuse them in the notifications gateway. Missing optional headers
  return `undefined`; they must never throw.
- When `@ClientIp()` is added (Task 7): it trusts `x-forwarded-for` only as
  governed by `trustProxy` in `main.ts`. It is an audit/attribution and
  rate-limit value only: never use it for authorization or identity unless a
  trusted proxy is proven to set it. Do not invent data-argument semantics
  (`@ClientIp('key')`) without defining them in the decorator itself.
- Metadata decorators: one key constant (`IS_PUBLIC_KEY`) exported beside the
  factory; consumers read via `Reflector.getAllAndOverride` with the handler
  before the class, so a handler-level setting overrides a class-level one.
- No business logic, Prisma, service calls, config reads, or input validation
  in decorators. Param decorators only read the request.

## Add new

- Metadata: `export const KEY = '...'` + factory returning `SetMetadata(KEY, value)`.
- Param: `createParamDecorator(...)`; keep the unused data parameter named
  `_data: unknown` to match the existing two.
- One decorator per file: `<name>.decorator.ts` (singular, matching
  `public.decorator.ts`); import with the `.js` suffix.

## Reference

- Parent: `../AGENTS.md`. Global NestJS rules: `../../../AGENTS.md`.
