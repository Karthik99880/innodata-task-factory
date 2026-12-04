# Task folder contract (frozen from `tasks/golden-zod-semver`)

Every generated task is one folder that `harbor run -p <task> -a nop|oracle -k 1 -o <out> --no-delete -y` accepts. Validated on Harbor 0.25.0: nop gives 0.0 and oracle gives 1.0.

```
<task>/
  instruction.md            the only thing the agent sees; must specify everything the feature tests check;
                            ends with template/instruction-footer.md appended verbatim
  task.toml                 schema 1.4; [metadata] base_commit (40 chars), repo, repo_url, license, origin, ...
  .gitignore                Harbor's template (filters uploads)
  environment/Dockerfile    identical for every task: copy of docker/zod-base/Dockerfile (pnpm only, no nub)
  environment/pnpm-lock.pinned.yaml  copy of docker/zod-base/pnpm-lock.pinned.yaml (the frozen install)
  solution/solve.sh         `git apply /solution/solution.patch` in /app
  solution/solution.patch   source changes ONLY: no test files, no lockfile, no generated output
  tests/test.sh             template/tests/test.sh, copied as-is (BASE_COMMIT and PROJECTS are its only parameters)
  tests/reporter.mjs        template/tests/reporter.mjs: "<project>::<file>::<fullName>" + state
  tests/grade.mjs           template/tests/grade.mjs: 0 if any p2p not passed, else passed f2p / total f2p
  tests/files/<repo path>   NEW feature test files, copied over /app at verify time
  tests/fail_to_pass.json   feature test IDs: fail before solve.sh, pass after
  tests/pass_to_pass.json   regression test IDs: pass before and after
```

## Rules the generator must respect

1. **Test IDs** are `<vitest project>::<repo-relative file>::<fullName>`, where fullName is the describe chain joined by ` > `. Duplicate IDs (typecheck reports each file twice) pass only if every occurrence passed.
2. **Scope** is the vitest projects `zod`, `compile-mode`, `@zod/mini` and `@zod/treeshaking`. `@zod/resolution` (attw) and `@zod/docs` are out of scope because they depend on the toolchain.
3. **Feature tests go in new files** under `tests/files/`, for example `packages/zod/src/v4/classic/tests/<feature>.test.ts`. Files under `packages/zod/src/` run in both `zod` and `compile-mode`, so the solution must work in both. Never edit an existing test file in the solution patch.
4. **Feature tests must not call `console.*`**: `scripts/fail-on-console.ts` makes any console call throw.
5. **Only test what instruction.md states**: exact messages, export names, types and JSON-Schema output. For example, zod/mini has no default locale (its messages are "Invalid input"), and custom string formats don't set `origin` on issues.
6. **Compute f2p/p2p with `scripts/derive_lists.py <task_dir>`**, which runs `tests/test.sh` itself with empty lists: once on the clean image, once after `solve.sh`. Don't approximate it. The treeshake tests refuse to run if `src/` is newer than the build, and test.sh rebuilds for exactly that reason. Any test that fails on the clean run, or regresses after the patch, disqualifies the patch or is left out of p2p.
7. **The solution patch may touch only non-test source under `packages/zod/src` or `packages/mini/src`.** derive_lists.py refuses any other patch, because the verifier reverts everything else.
8. **Wall-clock-flaky tests are kept out of p2p** (the `FLAKY` set in derive_lists.py). Currently that's v3 `string.test.ts::emoji validations`, which has a single cold 100 ms budget.
9. **LF line endings only** (`.gitattributes`). A CRLF `test.sh`, `solve.sh` or patch breaks in the Linux container.
10. **Regression traps seen so far** (they zero the reward):
   - `core/tests/locales/parity.test.ts`: any key added to the `en` FormatDictionary must be added to all ~70 locales.
   - `classic/tests/redos.test.ts`: every exported regex in `core/regexes.ts` must be ReDoS-safe (recheck).
   - `packages/treeshake/bundle-size.test.ts`: byte budgets on the built bundles.

## What test.sh does

1. Writes reward 0 up front, so a crash still leaves a reward file.
2. Resets everything to base_commit except non-test source under `packages/zod/src` and `packages/mini/src`. That covers tests, vitest configs, scripts, `package.json` files and the lockfile. It also deletes untracked files outside those directories and inside any `tests` directory. If the reset fails, it stops and the reward stays 0. The instruction footer tells the agent about this rule.
   Known limit: `node_modules` is not checked.
3. Copies `tests/files/` into `/app`.
4. Rebuilds zod and @zod/mini with `zshy` directly (no nub, no biome reformat).
5. Runs vitest once over the four projects with the reporter.
6. Grades (any vitest unhandled error also gives 0) and writes `/logs/verifier/{reward.txt, grading.json, results.json, vitest.log, vitest-redos.log, build.log, restore.log}`.

Verifier mode is `shared`. `harbor lint` flags this (`shared-verifier`). Separate mode would only pass declared artifacts to the verifier, and that would mean shipping /app with its node_modules. Step 2 is the mitigation.

## Harbor output (0.25.0, from a real run)

- `<out>/<job>/result.json`: `stats.evals["<agent>__adhoc"]` = `{n_trials, n_errors, metrics: [{mean}], reward_stats: {reward: {"<value>": [trial names]}}, exception_stats}`.
- `<out>/<job>/<task>__<id>/result.json`: `verifier_result.rewards.reward` (float; null on a crash), `exception_info`, `task_checksum`, `verifier_environment_mode`, and timings for environment_setup, agent_setup, agent_execution and verifier.
- `<out>/<job>/<task>__<id>/verifier/`: everything test.sh wrote under /logs/verifier, plus `test-stdout.txt`.
- `<out>/<job>/<task>__<id>/agent/oracle.txt`: solve.sh stdout (oracle only).

## Environment (no nub)

`docker/zod-base/Dockerfile` installs with pnpm only, never Nub. That's a precaution: zod's release.yml describes a 2026-09-21 incident in which a stolen nubjs/nub push credential was used to publish packages. As a result:
- `pnpm install --frozen-lockfile` fails because the lockfile is Nub-written (`ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY zod@4.6.7`).
  - We fixed it once, with `pnpm install --fix-lockfile --lockfile-only --ignore-scripts` on pnpm 10.34.9, and saved the result as `environment/pnpm-lock.pinned.yaml`.
  - Every build installs that file `--frozen-lockfile`, so the versions are identical on every machine. Then it runs `git checkout pnpm-lock.yaml`. The tree stays byte-identical to base_commit, and the Dockerfile asserts `git status --porcelain` is empty.
- `--ignore-scripts`: the root `prepare` (husky) and docs `postinstall` (fumadocs) scripts both call nub, and the tests need neither.
- Every `package.json` script calls nub, so `pnpm build`/`pnpm test` don't work in the image. The Dockerfile, test.sh and the instruction footer use the direct commands (`pnpm exec zshy`, `pnpm exec vitest`).
- Full `pnpm exec vitest run` on the image gives 8321/8323. The only failures are `packages/resolution/attw.test.ts` x2, which shell out to `nub` (evidence/zod-base/full-vitest-run.log). Both are out of scope. The 4 in-scope projects give 8319/8319.

## Evidence (evidence/golden-zod-semver)

Re-run in Docker on the hardened verifier and pinned lockfile (cold build, Harbor 0.25.0). With 2 CPUs the oracle still scores 1.0, but `redos.test.ts` took 35 s of its 60 s timeout, and on a loaded 10-core machine it timed out once. So test.sh now runs it alone, after the main run (`vitest-redos.log`), and merges its tests and modules into `results.json`. Its unhandled errors are not merged: vitest typechecks the whole project in that pass, so a partial solution's feature type errors would show up there and wrongly zero its score. A real redos failure still zeroes it through the missing or failed redos p2p IDs.

| run | agent | reward | f2p | p2p failed |
|---|---|---|---|---|
| nop | nop | 0.0 | 0/30 | 0/5629 |
| oracle | oracle | 1.0 | 30/30 | 0/5629 |
| mutant-leading-zeros | oracle with `mutant.patch` (regex accepts leading zeros) | 0.8 | 24/30 | 0/5629 |

`derive_lists-summary.json`: 0 regressions and 0 base failures. The 30 f2p tests fail before the patch and pass after.
A case where p2p caught a real regression: adding `semver: "semantic version"` to `locales/en.ts` failed `core/tests/locales/parity.test.ts` (every locale must translate every `en` key), so the reference solution had to drop it.

## Timings (M-series Mac, 10 CPU)

Image build ~80 s cold (cached afterwards). Each Harbor nop/oracle run takes ~45-75 s, of which the verifier is ~30 s (rebuild + 8364 test results). derive_lists.py takes ~70 s.
