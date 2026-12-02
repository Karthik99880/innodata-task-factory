#!/bin/bash
# Verifier for a zod feature task. Writes /logs/verifier/reward.txt:
#   0 if any pass_to_pass test fails, else the share of fail_to_pass tests that pass.
set -uo pipefail

BASE_COMMIT="b500a2ee95134f81d74da7911d7378dd2853d042"
PROJECTS=(zod compile-mode @zod/mini @zod/treeshaking)
LOGS=/logs/verifier
REPO=/app

mkdir -p "$LOGS"
echo 0 > "$LOGS/reward.txt"   # until grading says otherwise
cd "$REPO" || exit 0

# 1. Put the regression tests and the test harness back to their base-commit state, so the
#    agent cannot pass by editing or deleting them. Feature tests come from /tests/files.
P2P_FILES=$(node -e '
  const ids = JSON.parse(require("fs").readFileSync("/tests/pass_to_pass.json", "utf8"));
  console.log([...new Set(ids.map((id) => id.split("::")[1]))].join("\n"));')
HARNESS="vitest.config.ts vitest.root.mjs vitest.compile.config.ts tsconfig.json scripts/fail-on-console.ts scripts/enable-compile.ts packages/zod/vitest.config.ts packages/mini/vitest.config.ts packages/treeshake/package.json"
# shellcheck disable=SC2086
git checkout "$BASE_COMMIT" -- $HARNESS $P2P_FILES > "$LOGS/restore.log" 2>&1 || echo "restore failed" >> "$LOGS/restore.log"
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
