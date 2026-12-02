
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
