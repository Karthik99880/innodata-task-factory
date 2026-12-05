#!/bin/bash
# For each task (default: every folder in tasks/): derive lists, then nop and oracle in Docker; summary in runs/validate.
set -uo pipefail
cd "$(dirname "$0")/.."
[ $# -eq 0 ] && set -- tasks/*/
OUT=runs/validate
mkdir -p "$OUT"
: > "$OUT/summary.txt"
count() { python3 -c 'import json,sys; print(len(json.load(open(sys.argv[1]))))' "$1"; }
for t in "$@"; do
  t=${t%/}; name=$(basename "$t")
  if ! .venv/bin/python scripts/derive_lists.py "$t" > "$OUT/$name-lists.log" 2>&1; then
    echo "$name: LISTS FAILED (see $OUT/$name-lists.log)" | tee -a "$OUT/summary.txt"; continue
  fi
  r=()
  for a in nop oracle; do
    rm -rf "$OUT/$name-$a"
    .venv/bin/harbor run -p "$t" -a "$a" -k 1 -o "$OUT/$name-$a" --no-delete -y > "$OUT/$name-$a.log" 2>&1
    f=$(find "$OUT/$name-$a" -name reward.txt | head -1)
    r+=("$([ -n "$f" ] && cat "$f" || echo missing)")
  done
  echo "$name: nop=${r[0]} oracle=${r[1]} f2p=$(count "$t/tests/fail_to_pass.json") p2p=$(count "$t/tests/pass_to_pass.json")" | tee -a "$OUT/summary.txt"
done
git diff -- tasks > "$OUT/lists.patch"
echo "Send back: $OUT/summary.txt and $OUT/lists.patch"
