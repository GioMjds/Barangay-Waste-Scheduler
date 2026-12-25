# AGENTS.md

Scope: api/src/common/schemas/ - shared Zod schemas.

**Current reality:** this folder contains only this file — no shared schemas
exist yet (no uuid/name/iso-date/email schemas). Rules below are guidance for
the first shared schema a task adds. Feature-specific schemas stay in their
owning module folder (`modules/<name>/<name>.schema.ts`).

## Rules

- Import schemas via their .js suffixed paths (no barrel index.ts), e.g.
  `import { uuidSchema } from '../schemas/uuid.schema.js'`.
- Pass schemas to `@Body({ schema })` or `@Param('id', { schema })` only.
  Never manually `safeParse` in handlers — the global
  `StandardSchemaValidationPipe` (set in `main.ts`) handles it. There is no
  custom ZodValidationPipe in this codebase.
- Environment config does not belong here: add env vars to
  `src/config/env.config.ts` (`envSchema`) first.

## Reference

- Global NestJS rules: `../../../AGENTS.md`. Parent: `../AGENTS.md`.
