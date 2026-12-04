# Add a `z.semver()` string format

The repository at `/app` is [Zod](https://github.com/colinhacks/zod) v4.6.7, a TypeScript schema-validation library (a pnpm workspace; the library lives in `packages/zod`). Add a new string format that validates [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html) version strings, available from both `zod` (classic) and `zod/mini`.

## Required behaviour

### API

- `z.semver(params?)` exists in `zod` / `zod/v4` and in `zod/mini`. Like Zod's other top-level string formats (`z.hostname()`, `z.hex()`, `z.currencyCode()`), `params` is either an error-message string or the usual string-format params object (`{ error }`, `{ message }`, …).
- In classic Zod the return type is `z.ZodCustomStringFormat<"semver">`; in Zod Mini it is `z.ZodMiniCustomStringFormat<"semver">`. Both infer an input and output type of `string` (`z.input<…>` and `z.output<…>` / `z.infer<…>` are `string`). The core schema type `z.core.$ZodCustomStringFormat<"semver">` must be a member of the `z.core.$ZodStringFormatTypes` union.
- The schema's `format` is `"semver"` (`schema.format` in classic, `schema._zod.def.format` in both).
- The pattern is exported with the other built-in patterns as `z.regexes.semver` (i.e. from `packages/zod/src/v4/core/regexes.ts`, so it is also reachable as `z.core.regexes.semver`). It is a `RegExp`, and the schema's `_zod.def.pattern` is that same `RegExp` object.
- It composes like the other formats: inside objects and other containers, and as a check on a string schema: `z.string().check(z.semver())` (in both classic and mini).
- In Zod Mini it is used with the functional API: `z.parse(z.semver(), value)`, `z.safeParse(z.semver(), value)`.
- `z.toJSONSchema(z.semver())` produces exactly `{ $schema: "https://json-schema.org/draft/2020-12/schema", type: "string", format: "semver", pattern: z.regexes.semver.source }`.

A `.semver()` method on `z.string()` is **not** required; in Zod v4, new formats are top-level functions.

### What counts as a valid version

Accept exactly the strings allowed by the SemVer 2.0.0 grammar:

- `MAJOR.MINOR.PATCH`, three non-negative integers separated by dots. A numeric identifier may not have leading zeros (`0` is fine, `01` is not). Numbers can be arbitrarily large (`99999999999999999999.0.0` is valid).
- An optional pre-release part: a hyphen followed by one or more dot-separated identifiers made of `[0-9A-Za-z-]`. Identifiers must not be empty. Purely numeric pre-release identifiers must not have leading zeros (`1.0.0-0` is valid, `1.0.0-00` and `1.2.3-01` are not). Alphanumeric identifiers may start with a digit (`1.0.0-0a` is valid), and identifiers may consist of hyphens only (`1.0.0-x-y-z.--` is valid).
- An optional build-metadata part, after the pre-release part if present: a plus sign followed by one or more dot-separated, non-empty identifiers made of `[0-9A-Za-z-]`. Leading zeros are allowed in build metadata (`1.0.0+001` is valid).
- Nothing else. No leading `v`/`V`, no leading `-`, no surrounding whitespace, no trailing newline, fewer or more than three core components (`1`, `1.2`, `1.2.3.4`), no empty pre-release or build part (`1.2.3-`, `1.2.3+`, `1.2.3-+`), no empty identifiers (`1.2.3-alpha..1`, `1.2.3+build..1`), and no other characters (for example `_`, letters in the core version, or a second `+`). The empty string is invalid.

Examples: `0.0.0`, `1.2.3`, `1.0.0-alpha.1`, `1.0.0-0.3.7`, `1.0.0-0A.is.legal`, `1.0.0-rc.1+build.123` and `1.0.0+21AF26D3----117B344092BD` are valid. `01.2.3`, `1.02.3`, `1.2.03`, `1.2`, `v1.2.3`, `1.2.3-01`, `1.2.3-alpha.01`, `1.2.3-alpha..1`, `1.2.3+build+meta`, `1.2.3-alpha_beta` and `1.2.3.4` are invalid.

### Errors

- A string that is not a valid version produces exactly one issue with `code: "invalid_format"` and `format: "semver"`, at the path of the value being validated (for example `["version"]` when the schema is the `version` property of an object, and `[]` at the top level). This holds both for `z.semver()` itself and for `z.string().check(z.semver())`.
- With the default English error map (classic Zod), the message is `Invalid semver`. Do not add `semver` to the locale dictionaries; the default message comes from the existing `Invalid ${format}` fallback, which uses the format name.
- A custom message passed as a string (`z.semver("Bad version")`) or as `{ error }` / `{ message }` replaces the default message.
- Non-string input (numbers, `null`, `undefined`, objects, arrays) fails with the usual issue `code: "invalid_type"`, `expected: "string"`, and no `invalid_format` issue.

## Constraints

- Keep all existing tests passing, including the ReDoS check (`packages/zod/src/v4/classic/tests/redos.test.ts`), which runs every pattern exported from `core/regexes.ts`. The pattern must not backtrack catastrophically. The bundle-size budgets in `packages/treeshake` must also still hold.
- Don't change existing public behaviour or existing tests.
- Tests run with `scripts/fail-on-console.ts`, so the implementation must not log to the console.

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
