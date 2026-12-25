# AGENTS.md

Scope: `api/src/common/utils/` - small pure helpers shared across modules.

## Rules

- Add only when the same logic is needed by 2+ modules. Single-use helpers
  stay in their module folder (e.g. `modules/locations/municipality-match.ts`),
  even if generic-looking.
- Pure functions: same input -> same output, no Nest decorators, no DI, no
  Prisma, no `ExecutionContext`, no imports from `modules/` (prevents cycles).
  Needs request/metadata access -> belongs in `decorators/`, `guards/` or a
  pipe, not utils.
- No business rules (pricing, eligibility, role policy). Utils manipulate
  data shapes; modules decide meaning.
- Deterministic, side-effect-free where possible. Anything writing logs, DB
  or HTTP is not a util.
- One helper per file: `<name>.util.ts` (the existing file is
  `first-header-value.ts` - match existing import paths), named exports. Test
  beside it: `<name>.util.spec.ts` (Vitest).

## Reference

- Parent: `../AGENTS.md`. Global NestJS rules: `../../../AGENTS.md`.
