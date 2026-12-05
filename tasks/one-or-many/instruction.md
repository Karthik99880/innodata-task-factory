# Add a one-or-many schema combinator

The repository at `/app` is Zod v4.6.7. Add `z.oneOrMany(schema, params?)` to classic Zod and Zod Mini. It accepts either one input for the supplied schema or an array of such inputs, and returns an array of parsed outputs.

## Required behaviour

### API and types

- Export `oneOrMany` from `zod`, `zod/v4`, and `zod/mini`. It takes an element schema followed by an optional string or standard schema params object; omitting the second argument is supported.
- For an element schema `S`, the combinator's input type is `z.input<S> | z.input<S>[]` and its output type is `z.output<S>[]`. Preserve the distinction between input and output for transforming schemas.
- The result is a Zod schema usable with the usual parsing APIs and as a field in an object schema.

### Parsing and selection

- First parse the entire input with the element schema. If that succeeds, return an array containing its parsed output. This rule also applies when the input is an array, including an empty array.
- If that parse fails and the original input is an array, parse each array element with the element schema and return the parsed outputs in input order if all succeed. An empty array therefore returns `[]` when it does not itself parse as the element schema.
- If the input is not an array and the element parse fails, report the element schema's issues. If the input is an array and its whole-input parse fails, discard those whole-input issues and report the issues from parsing its elements instead. Prefix each element issue's path with its index, preserving any existing path inside the element. Preserve element order when reporting issues.
- In particular, with `z.oneOrMany(z.array(z.string()))`, `["a", "b"]` produces `[["a", "b"]]`, while `[["a"], ["b"]]` produces `[["a"], ["b"]]`.
- Apply element transformations to both single values and array elements. Support async element schemas with `parseAsync` and `safeParseAsync`, including the same single-first selection and paths.

### Errors

- Do not wrap the selected element issues in an `invalid_union` issue or add an issue of your own. Preserve their codes and fields. Element-level custom messages remain intact.
- In classic Zod with the default English locale, parsing `42` with `z.oneOrMany(z.string())` produces exactly one issue: `{ code: "invalid_type", expected: "string", path: [], message: "Invalid input: expected string, received number" }`. Parsing `["a", 42]` produces that same issue with path `[1]`.
- For an object field named `items` containing this combinator, an invalid second array element has path `["items", 1]`. For an element object with a string field named `name`, an invalid `name` in the second array element has path `[1, "name"]`.
- `params` is accepted in the same string or object forms as other schema constructors. Forwarded element issues retain the element schema's own error handling; the combinator does not replace them with a new issue.

## Constraints

- Keep existing public behaviour and tests intact. Do not add locale keys or exported regexes for this feature.
- Do not log to the console.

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
