#!/bin/bash
set -uo pipefail

BASE_COMMIT="b500a2ee95134f81d74da7911d7378dd2853d042"
PROJECTS=(zod compile-mode @zod/mini @zod/treeshaking)
LOGS=/logs/verifier
REPO=/app
SRC=(packages/zod/src packages/mini/src)

mkdir -p "$LOGS"
echo 0 > "$LOGS/reward.txt"
cd "$REPO" || exit 0

# Only non-test source under packages/{zod,mini}/src is the agent's; everything else is reset to BASE_COMMIT (fails closed).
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

{
  (cd packages/zod && pnpm --reporter=silent exec zshy --project tsconfig.build.json && node ../../scripts/write-stub-package-jsons.ts)
  (cd packages/mini && pnpm --reporter=silent exec zshy --project tsconfig.build.json)
} > "$LOGS/build.log" 2>&1 || echo "BUILD FAILED" >> "$LOGS/build.log"

PROJECT_ARGS=()
for p in "${PROJECTS[@]}"; do PROJECT_ARGS+=(--project "$p"); done
VITEST_RESULTS_PATH="$LOGS/results.json" pnpm --reporter=silent exec vitest run "${PROJECT_ARGS[@]}" \
  --exclude '**/redos.test.ts' --reporter=default --reporter=/tests/reporter.mjs > "$LOGS/vitest.log" 2>&1
echo "vitest exit code: $?" >> "$LOGS/vitest.log"
VITEST_RESULTS_PATH="$LOGS/results-redos.json" pnpm --reporter=silent exec vitest run redos.test.ts "${PROJECT_ARGS[@]}" \
  --passWithNoTests --reporter=default --reporter=/tests/reporter.mjs > "$LOGS/vitest-redos.log" 2>&1
echo "vitest exit code: $?" >> "$LOGS/vitest-redos.log"
node -e 'const fs = require("fs"), [a, b] = process.argv.slice(1);
if (fs.existsSync(a) && fs.existsSync(b)) {
  const r = JSON.parse(fs.readFileSync(a)), s = JSON.parse(fs.readFileSync(b));
  for (const k of ["tests", "modules", "unhandledErrors"]) r[k].push(...s[k]);
  fs.writeFileSync(a, JSON.stringify(r));
}' "$LOGS/results.json" "$LOGS/results-redos.json"

node /tests/grade.mjs "$LOGS/results.json" /tests/fail_to_pass.json /tests/pass_to_pass.json \
  "$LOGS/reward.txt" "$LOGS/grading.json"
exit 0
