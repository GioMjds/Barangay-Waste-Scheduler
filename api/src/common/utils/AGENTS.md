# AGENTS.md

Scope: `api/src/common/utils/` - small pure helpers shared across modules.
Existing files: `unique-violation.ts`, `schedule.ts` (+ `schedule.spec.ts`).

## Rules

- Add only when the same logic is needed by 2+ modules (e.g. `schedule.ts` —
  Manila date math consumed by pickups, public, and notifications). This is
  deliberately distinct from the feature-module layer (`src/modules/<feature>/`
  controller/service/module triads): a shared pure helper is **not** a
  feature module — no controller, service, module, or registration.
  Single-use helpers stay in their module folder, even if generic-looking.
- Pure functions: same input -> same output, no Nest decorators, no DI, no
  Prisma, no `ExecutionContext`, no imports from `modules/` (prevents cycles),
  no clock reads (`Date.now()` / bare `new Date()` — callers pass `now`).
  Needs request/metadata access -> belongs in `decorators/`, `guards/` or a
  pipe, not utils. Anything writing logs, DB or HTTP is not a util.
- No policy/business decisions (barangay scoping, roles, status rules) —
  modules decide meaning. Utils may encode shared deterministic semantics
  (e.g. weekday numbering, Manila deadlines in `schedule.ts`); modules apply
  them.
- One helper per file, named after the helper (`schedule.ts`,
  `unique-violation.ts` — no `.util` suffix in this codebase), named exports,
  imported with the `.js` suffix and no barrels. Test beside it:
  `<name>.spec.ts` (Vitest globals).

## Reference

- Parent: `../AGENTS.md`. Global NestJS rules: `../../../AGENTS.md`.
