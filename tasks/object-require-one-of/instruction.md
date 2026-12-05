# Add an object require-one-of check

The repository at `/app` is Zod v4.6.7, a TypeScript schema-validation library. Add an object-level check that requires at least one of a list of properties to have a value other than `undefined`, available in classic Zod and Zod Mini.

## Required behaviour

### API and types

- In `zod/v4`, `z.object(shape).requireOneOf(keys, params?)` returns a new object schema with the check appended. It retains the original schema's object methods, shape, input type, and output type; the check does not narrow the inferred type. Calling it must not modify the original schema.
- `keys` is a readonly or mutable array of string keys of the object shape. TypeScript must reject keys outside `keyof` the shape. An empty array is accepted by the type signature but throws an `Error` immediately when the method is called.
- In `zod/mini`, export `z.requireOneOf(keys, params?)` as a check usable with `z.object(shape).check(z.requireOneOf(keys, params?))`. It accepts readonly or mutable arrays of string keys and throws an `Error` immediately when called with an empty array. Mini's standalone check does not need to reject keys outside a particular object's shape at compile time.
- For both APIs, `params` may be a message string, `{ error: string }`, or `{ message: string }`. These replace the default message. No other new parameter forms are required.

### Validation

- Apply the check to the parsed object value. It succeeds if at least one listed property's value is not `undefined`. Thus an absent property and a property explicitly set to `undefined` both count as absent; `null`, `false`, `0`, and the empty string count as present. The property schemas still validate normally.
- A successful parse returns the usual parsed object, including the normal object behavior for unknown keys and transformed or defaulted properties. A single-key list applies the same rule to that key.
- If none of the listed properties has a defined value, add exactly one `custom` issue at the object's path. With the default English locale in classic Zod, its message is `At least one of "email", "phone" is required` for keys `['email', 'phone']`: enclose each key in double quotes, join them with comma and space in the supplied order, and use the same wording for a single key. The finalized issue contains `code`, `path`, and `message`, with no feature-specific fields. Nested objects prefix the path in the usual way.
- Follow normal Zod check ordering and abort semantics. In particular, a continuable field validation issue does not suppress this object check: field issues precede the object issue. An aborting field issue such as `invalid_type` prevents the object check from running. Non-object input receives the usual `invalid_type` issue.

## Constraints

- Keep existing public behavior and tests intact. Do not add locale keys.
- Support both normal and compile-mode object parsing, and do not log to the console.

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
