# Add a maximum decimal places check for numbers

The repository at `/app` is Zod v4.6.7, a TypeScript schema-validation library. Add a number check that limits the number of decimal places, available through classic Zod and Zod Mini.

## Required behaviour

### API

- In `zod` / `zod/v4`, `z.number().maxDecimals(n, params?)` returns a number schema and can be chained with existing number methods. Its inferred input and output types remain `number`.
- In `zod/mini`, `z.maxDecimals(n, params?)` returns a check usable as `z.number().check(z.maxDecimals(n))`. The resulting schema's inferred input and output types remain `number`.
- `n` must be a non-negative integer. A negative number, a fractional number, `NaN`, or either infinity throws synchronously when the method or check is called. The thrown error's message and type are not specified.
- `params` accepts an error-message string or an object with `error` or `message` containing a string, following existing Zod error customization conventions. A supplied message replaces the default message.

### Decimal places

- Count decimal places in the shortest decimal representation of the JavaScript number, as produced by `String(value)`, after expanding any exponent. For example, `1e-7` has seven decimal places, and `1.23e-7` has nine. A positive exponent shifts the decimal point to the right. Ignore the sign. Written trailing zeros cannot be distinguished after conversion to a number.
- A finite number passes when its decimal-place count is at most `n`; successful parsing returns the original number. Integers, including zero and numbers represented with positive exponents, always pass. `maxDecimals(0)` therefore accepts integers and rejects non-integers.
- For example, `1.23` passes and `1.234` fails with a limit of two; `0.3` passes but `0.1 + 0.2` fails. Negative values behave like their positive counterparts.
- Non-number inputs, `NaN`, and infinities continue to fail the number schema with the usual `invalid_type` issue.

### Errors and composition

- Each failed decimal check emits one issue with `code: "custom"` and `params: { maxDecimals: n }`. At the root its path is `[]`; inside a container the path identifies the value.
- In classic Zod with its default English configuration, the default message is exactly `Number must have at most ${n} decimal places`. A custom message replaces it. Mini's default locale behavior is unchanged.
- Checks compose with existing number checks. Non-aborting failed checks report their issues in the order the checks were added.

## Constraints

- Keep existing public behavior and tests unchanged. Do not add locale keys or exported regular expressions.
- Support both the ordinary and compile-mode Vitest projects. Do not log to the console.
- Consider runtime performance, memory consumption, and bundle size, including Zod Mini, when implementing the check.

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
