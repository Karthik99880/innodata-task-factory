"""Measured repair rounds for redact's bundle-size overrun: the agent edits, this script rebuilds and measures.
Usage: python scripts/shrink_redact.py <work dir used by pipeline.run, e.g. C:/Users/you/tf-work>"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from pipeline.generate import REBUILD, diff, excerpt, regressions, reset, sh, vitest, write  # noqa: E402
from pipeline.llm import ask  # noqa: E402

WORK = Path(sys.argv[1])
REPO, GEN = WORK / "zod", WORK / "gen" / "redact"
BASELINE = set((WORK / "baseline.txt").read_text(encoding="utf-8").splitlines())

PROMPT = """The redact feature in this repository works and all of its tests pass, but a zod-mini bundle-size test fails:
{status}

Shrink the code that every bundle includes, without changing any behaviour. Only code reachable from a plain
z.boolean() parse counts: the $ZodType base constructor in packages/zod/src/v4/core/schemas.ts and finalizeIssue in
packages/zod/src/v4/core/util.ts. redact() and its helpers are tree-shaken away when unused, so their size is free.

Known constraints from earlier attempts:
- Do not wrap _zod.run directly after clone(): compile mode installs its own shim through _zod.deferred, so a wrapper
  installed outside deferred makes parsing recurse forever.
- The `iss = ctx?.redact?.(iss) ?? iss` step in finalizeIssue is required; removing it breaks 11 tests.
Ideas: drop the `def.redact?.(inst)` hook from the base constructor by reusing a hook that already exists there (for
example the onattach callbacks that checks get at construction, or anything else already run per instance), or
shorten the expressions that remain in finalizeIssue.

Change only non-test source under packages/zod/src and packages/mini/src and do not edit tests. You cannot run esbuild
or vitest here; I will rebuild, measure the bundle and run every test after you finish.
"""


def bundle_status() -> str:
    sh(REBUILD, REPO)
    r = sh("node node_modules/vitest/vitest.mjs run --project @zod/treeshaking bundle-size", REPO)
    out = re.sub(r"\x1b\[[0-9;]*m", "", r.stdout + r.stderr)
    over = re.findall(r"(zod-[\w-]+) stays under \d+.*?expected (\d+) to be less than or equal to (\d+)", out, re.S)
    return "; ".join(f"{n} is {a} gzipped bytes, budget {b} ({int(a) - int(b)} over)" for n, a, b in over)


spec = json.loads((GEN / "spec.json").read_text(encoding="utf-8"))
tests = {"packages/zod/src/v4/classic/tests/redact.test.ts": spec["classic_test"],
         "packages/zod/src/v4/mini/tests/redact.test.ts": spec["mini_test"]}
reset(REPO)
assert sh(f'git apply "{GEN / "solution.patch"}"', REPO).returncode == 0
status = bundle_status()
print("start:", status, flush=True)
for attempt in range(1, 4):
    ask(PROMPT.format(status=status), cwd=str(REPO), tools="Read,Edit,Write,Glob,Grep,Bash", timeout=3600)
    write(tests, REPO)
    rc, summary, out = vitest(REPO, tests)
    if rc:
        status = "Your last change broke the feature tests (bundle not measured):\n" + excerpt(out)[:4000]
        print(f"attempt {attempt}: feature tests fail: {summary}", flush=True)
        continue
    status = bundle_status()
    if status:
        print(f"attempt {attempt}: still over: {status}", flush=True)
        continue
    problems, out = regressions(REPO, BASELINE)
    if problems:
        status = "The bundle now fits, but these existing tests break:\n" + "\n".join(problems) + "\n" + out[:4000]
        print(f"attempt {attempt}: regressions: {problems}", flush=True)
        continue
    (GEN / "solution.patch").write_text(diff(REPO), encoding="utf-8", newline="\n")
    print(f"attempt {attempt}: CLEAN, patch saved", flush=True)
    break
else:
    print("gave up after 3 attempts", flush=True)
reset(REPO)
