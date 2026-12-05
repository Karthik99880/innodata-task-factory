#!/bin/bash
# Runs the oracle with each evidence/mutants/<task>.patch in place of the reference solution; rewards in runs/mutants.
set -uo pipefail
cd "$(dirname "$0")/.."
OUT=runs/mutants
mkdir -p "$OUT"
: > "$OUT/summary.txt"
for m in evidence/mutants/*.patch; do
  name=$(basename "$m" .patch); tmp="$OUT/task-$name"
  rm -rf "$tmp" "$OUT/$name" && cp -r "tasks/$name" "$tmp" && cp "$m" "$tmp/solution/solution.patch"
  .venv/bin/harbor run -p "$tmp" -a oracle -k 1 -o "$OUT/$name" --no-delete -y > "$OUT/$name.log" 2>&1
  f=$(find "$OUT/$name" -name reward.txt | head -1)
  echo "$name: mutant reward=$([ -n "$f" ] && cat "$f" || echo missing)" | tee -a "$OUT/summary.txt"
done
