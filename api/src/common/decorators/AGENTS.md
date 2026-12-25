# AGENTS.md

Scope: `api/src/common/decorators/` - reusable custom decorators.

## Rules

- `@Public()`: only for genuinely unauthenticated routes. It sets metadata
  only - it disables nothing by itself today because `JwtAuthGuard` is not
  registered, and it never disables throttling. Still apply it to every open
  route so the route stays correct if auth is wired later; never present it
  as the security mechanism for a route.
- Param decorators: `createParamDecorator((_data, ctx) => ...)` with
  `ctx.switchToHttp().getRequest<Request>()`. HTTP-only - they throw in
  WebSocket/RPC contexts, so never reuse them in the notifications gateway.
  Missing optional headers return `undefined`; they must never throw.
- `@ClientIp()` trusts `x-forwarded-for`. It is an audit/attribution value
  only: never use it for authorization, abuse decisions, or identity unless a
  trusted proxy is proven to set it. `@ClientIp('key')`/`@UserAgent('key')`
  data arguments are ignored by the current implementations - do not invent
  semantics for them without changing the decorator.
- Metadata decorators: one key constant (`IS_PUBLIC_KEY`) exported beside the
  factory; consumers read via `Reflector.getAllAndOverride` with the handler
  before the class, so a handler-level setting overrides a class-level one.
- No business logic, Prisma, service calls, config reads, or input validation
  in decorators. Param decorators only read the request.

## Add new

- Metadata: `export const KEY = '...'` + factory returning `SetMetadata(KEY, value)`.
- Param: `createParamDecorator(...)`; keep the unused data parameter named
  `_data: unknown` to match the existing two.
- One decorator per file: `<name>.decorator.ts` (singular, matching all three
  existing files); import with the `.js` suffix.

## Reference

- Parent: `../AGENTS.md`. Global NestJS rules: `../../../AGENTS.md`.
