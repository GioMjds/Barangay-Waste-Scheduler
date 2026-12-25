# AGENTS.md

Scope: `api/src/config/` - environment configuration. Single file:
`env.config.ts` (`envSchema` + `validateEnv` + inferred `Env` type).
Note: `PORT`, `CORS_ORIGIN`, and `TRUST_PROXY` are **not** in the schema yet
(`main.ts` falls back to 4000 for `PORT` and reads `TRUST_PROXY` from
`process.env` pre-bootstrap) — add each to `envSchema` in the change that
needs it.

## Rules

- Add every new env var to `envSchema` first, with a default or an explicit
  optional/required decision, then read it via injected `ConfigService`.
  Never read `process.env` in `src/` (sole exceptions outside `src/`:
  `prisma/db.ts` and `prisma.config.ts`, both `DATABASE_URL`).
- `ConfigModule.forRoot({ isGlobal: true, validate: validateEnv, cache: true })`
  is wired once in `app.module.ts`; validation is fail-fast at boot
  (`validateEnv` throws listing every issue). Do not create a second
  `forRoot`, a `registerAs` namespace, or a feature config module.
- Access patterns already in use - follow them: `config.getOrThrow<string>(key)`
  for schema-required values (storage AWS settings), `config.get<string>(key, fallback)`
  only for schema-defaulted or optional values. Never non-null-assert
  `config.get(...)` in feature code, and never re-implement defaults that the
  schema already provides.
- Zod v4 style: `z.email()` / `z.url()` top-level (not `z.string().email()`),
  `z.coerce.number()` for `PORT`, string enums for `NODE_ENV`/`COOKIE_*`.
- No real secret values in code or docs; `.env.example` lists names only -
  never copy a value out of any `.env*` file into code, tests, or docs.

## Reference

- Global NestJS rules: `../../AGENTS.md`.
