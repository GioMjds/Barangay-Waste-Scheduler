# AGENTS.md

Scope: api/src/common/schemas/ - shared Zod schemas: uuid, name, iso-date, email, non-empty-patch.

## Rules

- Import these schemas via their .js suffixed paths (no barrel index.ts). Example: import { uuidSchema } from ../schemas/uuid.schema.js.
- Pass schemas to @Body({ schema }) or @Param(id, { schema }) only. Never manually safeParse in handlers � the global StandardSchemaValidationPipe (or per-route ZodValidationPipe) handles it.
- When adding a new shared schema, add it to env.schema.ts first if it relates to environment config; otherwise place it here and reference it by full path.

## Gotchas

- ZodValidationPipe currently returns safeParse result object instead of parsed data � known bug. Use StandardSchemaValidationPipe (global) or pass the schema directly to @Body({ schema }) instead.
- Do not reuse email.schema.ts for username validation; the patterns differ and the schema is strict about @ presence.

## Reference

- Global NestJS rules: ../../AGENTS.md.
