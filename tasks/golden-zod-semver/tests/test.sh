#!/bin/bash
# Verifier for a zod feature task. Writes /logs/verifier/reward.txt:
#   0 if any pass_to_pass test fails, else the share of fail_to_pass tests that pass.
set -uo pipefail

BASE_COMMIT="b500a2ee95134f81d74da7911d7378dd2853d042"
PROJECTS=(zod compile-mode @zod/mini @zod/treeshaking)
LOGS=/logs/verifier
REPO=/app
SRC=(packages/zod/src packages/mini/src)

mkdir -p "$LOGS"
echo 0 > "$LOGS/reward.txt"   # until grading says otherwise
cd "$REPO" || exit 0

# 1. Only non-test source under packages/{zod,mini}/src is the agent's to change. Everything else
#    (tests, vitest configs, scripts, package.json files, lockfile) goes back to base_commit and
#    untracked files outside the source dirs or inside any tests dir are removed. Fails closed.
# ponytail: node_modules is not verified; add a content-hash manifest if agents start patching deps.
EXCLUDE_SRC=()
for d in "${SRC[@]}"; do EXCLUDE_SRC+=(":(exclude)$d"); done
TEST_DIRS=(":(glob)packages/*/src/**/tests/**")
if ! {
  git checkout "$BASE_COMMIT" -- . "${EXCLUDE_SRC[@]}" \
    && git checkout "$BASE_COMMIT" -- "${TEST_DIRS[@]}" \
    && git clean -fdq -- . "${EXCLUDE_SRC[@]}" \
    && git clean -fdq -- "${TEST_DIRS[@]}"
} > "$LOGS/restore.log" 2>&1; then
  echo "RESTORE FAILED: not grading" >> "$LOGS/restore.log"
  exit 0
fi
git status --short >> "$LOGS/restore.log" 2>&1
cp -r /tests/files/. "$REPO/"

# 2. Rebuild zod and @zod/mini: the treeshake tests bundle the built package.
#    Same steps as the packages' build scripts, without the nub wrapper or the biome reformat.
{
  (cd packages/zod && pnpm --reporter=silent exec zshy --project tsconfig.build.json && node ../../scripts/write-stub-package-jsons.ts)
  (cd packages/mini && pnpm --reporter=silent exec zshy --project tsconfig.build.json)
} > "$LOGS/build.log" 2>&1 || echo "BUILD FAILED" >> "$LOGS/build.log"

# 3. Run the in-scope vitest projects once, recording project-qualified test IDs.
PROJECT_ARGS=()
for p in "${PROJECTS[@]}"; do PROJECT_ARGS+=(--project "$p"); done
VITEST_RESULTS_PATH="$LOGS/results.json" pnpm --reporter=silent exec vitest run "${PROJECT_ARGS[@]}" \
  --reporter=default --reporter=/tests/reporter.mjs > "$LOGS/vitest.log" 2>&1
echo "vitest exit code: $?" >> "$LOGS/vitest.log"

# 4. Grade.
node /tests/grade.mjs "$LOGS/results.json" /tests/fail_to_pass.json /tests/pass_to_pass.json \
  "$LOGS/reward.txt" "$LOGS/grading.json"
exit 0
