# Add number and bigint clamping

The repository at `/app` is Zod v4.6.7, a TypeScript schema-validation library. Add a clamp overwrite for number and bigint schemas in classic Zod and Zod Mini.

## Required behaviour

### API and types

- In `zod` and `zod/v4`, add `z.number().clamp(min, max)` and `z.bigint().clamp(min, max)`. Each method takes two bounds of the schema's primitive type and returns the same schema type, preserving its input and output types and chainable methods.
- Export `z.clamp(min, max)` from both classic Zod and `zod/mini`. It returns an overwrite check suitable for `.check()`: `z.number().check(z.clamp(0, 10))` and `z.bigint().check(z.clamp(0n, 10n))`. Number bounds produce `z.core.$ZodCheckOverwrite<number>` and bigint bounds produce `z.core.$ZodCheckOverwrite<bigint>`. The two bounds must have the same primitive type.
- For both APIs, if `min > max`, throw an `Error` with the exact message `Minimum must be less than or equal to maximum` when the method or check is constructed. Equal bounds are valid.

### Clamping and ordering

- Clamp values below `min` to `min` and values above `max` to `max`; return values in the inclusive range unchanged. This applies to numbers and bigints. In particular, preserve the sign of an in-range `-0`.
- Clamp is an overwrite check, not a range validation error. Checks execute in their declared order: a preceding `.max(10)` sees the original value, while a `.max(10)` following `.clamp(0, 10)` sees the clamped value. Existing non-aborting issues from earlier checks still make parsing fail.
- Clamp does not bypass base validation. `NaN`, infinities and non-number inputs fail number validation; non-bigint inputs fail bigint validation. For `NaN`, the usual issue has `code: "invalid_type"`, `expected: "number"`, `received: "NaN"`, and the value's path. In classic Zod with the default English locale its message is `Invalid input: expected number, received NaN`.
- Existing range checks retain their usual issues. For example, `.max(10).clamp(0, 10)` parsing `15` produces a `too_big` issue with `origin: "number"`, `maximum: 10`, `inclusive: true` and path `[]`; its default classic message is `Too big: expected number to be <=10`. A later `.min(5)` after `.clamp(0, 3)` parsing `10` produces a `too_small` issue with `origin: "number"`, `minimum: 5`, `inclusive: true` and path `[]`.
- Clamp composes inside objects, retaining normal issue paths. Both synchronous and asynchronous parsing return the clamped value.

## Constraints

- Preserve existing public behaviour and existing tests. Use the existing overwrite-check machinery and normal check ordering.
- Do not add locale keys or log to the console. Consider runtime performance, memory consumption and bundle size, including Zod Mini.

## How to build and test in this environment

The repository is at `/app` and uses pnpm. The `nub` tool that the `package.json` scripts call is not installed, so `pnpm test` and `pnpm build` don't work here. Use these commands from `/app` instead:

- Run one test file (add `-t "<test name>"` to filter): `pnpm exec vitest run --project zod packages/zod/src/v4/classic/tests/string.test.ts`
- Run all relevant tests: `pnpm exec vitest run --project zod --project compile-mode --project @zod/mini --project @zod/treeshaking`
  Type-level assertions (`expectTypeOf`) are type-checked during the vitest run. Tests under `packages/zod/src` also run in the `compile-mode` project.
- Rebuild `zod` and `@zod/mini` (the `@zod/treeshaking` tests bundle the built output, and refuse to run with "Run `nub run build` first" while it is stale): `(cd packages/zod && pnpm exec zshy --project tsconfig.build.json && node ../../scripts/write-stub-package-jsons.ts) && (cd packages/mini && pnpm exec zshy --project tsconfig.build.json)`
- Run a scratch script against the source without rebuilding: `pnpm exec tsx --conditions @zod/source scratch.ts`
- Format and lint: `pnpm exec biome check --write <files>`

pnpm prints the warning "This project is configured to use nub" on every command. It is harmless.

Before grading, everything outside `packages/zod/src` and `packages/mini/src`, and every `tests` directory, is reset to the original commit. Put your implementation in non-test source files under those two directories, and don't add or upgrade dependencies.
