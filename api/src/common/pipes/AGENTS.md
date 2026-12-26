# AGENTS.md

Scope: `api/src/common/pipes/` - custom Nest pipes shared across modules. A pipe transforms/validates one parameter and returns its replacement value; it never shapes responses or touches business data.

## Rules

- One pipe per file, named after the export (`parse-id.pipe.ts` -> `ParseIdPipe`), `@Injectable()` singleton implementing `PipeTransform<In, Out>`, imported with the `.js` suffix.
- Pipes validate/transform the single value they receive and return the replacement. No Prisma queries, no service calls, no config reads, no header/request access (param decorators own request context; guards own allow/deny). A pipe needing dependencies is probably feature logic in the wrong layer.
- Malformed input -> `BadRequestException` (400). Business-rule violations (404 scope hiding, 409 conflicts) belong in services via `DomainException`, never in pipes.
- Defining the class wires nothing: reference it in the param decorator (`@Param('id', ParseIdPipe)`). Never register feature pipes as `APP_PIPE` in `app.module.ts` — genuinely app-wide pipes only, registered once.
- New pipe = a second module needs the same transform. Single-feature param handling stays in its module (or use `ParseIdPipe` directly for int4 ids).

## Gotchas

- Validation is split by parameter kind: the global `StandardSchemaValidationPipe` (`main.ts`) handles `@Body({ schema })` / `@Query({ schema })`; `ParseIdPipe` is the `:id` path-param counterpart. Pipes run after guards, before handlers — on `@Roles` routes an unauthenticated caller gets 401 before a bad id gets 400; on `@Public()` routes a bad id is a direct 400.
- The `/^\d+$/` check rejects `-1`, `1.5`, `abc`, `1e3`, leading `+`/spaces; the range check rejects `0` and values above int4 max before Postgres can error. `007` is accepted as `7` — harmless.
- Keep the int4 bound in sync with the contract: ids are `Int @id @default(autoincrement())` (int4). If a future id column becomes int8, this pipe under-accepts rather than breaking — widen `MAX_INT4` deliberately with that schema change.

## Reference

- Parent: `../AGENTS.md`. Global NestJS rules: `../../../AGENTS.md`.
