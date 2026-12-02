#!/usr/bin/env python3
"""Derive tests/fail_to_pass.json and tests/pass_to_pass.json for a task by running the
task's own tests/test.sh in the task image: once on the clean base, once after solve.sh.

  f2p = feature-file tests that are not passing before and pass after
  p2p = every other test that passes both before and after, minus wall-clock-flaky tests

Exits non-zero (and writes nothing) if the patch touches anything but non-test source under
packages/{zod,mini}/src, regresses any test, leaves a feature test failing, or if any
non-feature test fails on the clean base.

Usage: derive_lists.py <task_dir> [--image zod-base:4.6.7] [--out runs/lists/<task>]
"""
import argparse
import json
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

# Single-shot wall-clock assertions (100 ms budget on a cold call) that can fail on a slow judge machine.
FLAKY = {
    "zod::packages/zod/src/v3/tests/string.test.ts::emoji validations",
    "compile-mode::packages/zod/src/v3/tests/string.test.ts::emoji validations",
}
EDITABLE = re.compile(r"^packages/(zod|mini)/src/(?!.*/tests/)")


def statuses(results_path: Path) -> dict[str, bool]:
    st: dict[str, bool] = {}
    for t in json.loads(results_path.read_text(encoding="utf-8"))["tests"]:
        st[t["id"]] = st.get(t["id"], True) and t["state"] == "passed"
    return st


def patch_files(patch: Path) -> set[str]:
    text = patch.read_text(encoding="utf-8")
    return set(re.findall(r"^\+\+\+ b/(\S+)", text, re.M)) | set(re.findall(r"^--- a/(\S+)", text, re.M))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("task_dir", type=Path)
    ap.add_argument("--image", default="zod-base:4.6.7")
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()
    task = args.task_dir.resolve()
    out = (args.out or Path("runs/lists") / task.name).resolve()

    outside = sorted(f for f in patch_files(task / "solution/solution.patch") if not EDITABLE.match(f))
    if outside:
        print(f"solution.patch touches files the verifier reverts: {outside}", file=sys.stderr)
        return 1

    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    feature_files = sorted(p.relative_to(task / "tests/files").as_posix() for p in (task / "tests/files").rglob("*") if p.is_file())

    with tempfile.TemporaryDirectory() as tmp:
        tests = Path(tmp) / "tests"
        shutil.copytree(task / "tests", tests)
        (tests / "fail_to_pass.json").write_text("[]", encoding="utf-8")
        (tests / "pass_to_pass.json").write_text("[]", encoding="utf-8")
        script = (
            "bash /tests/test.sh; cp -r /logs/verifier /out/pre; "
            f"git checkout -q -- . && rm -f -- {' '.join(shlex.quote(f) for f in feature_files)}; "
            "bash /solution/solve.sh > /out/solve.log 2>&1 || { echo SOLVE_FAILED; exit 3; }; "
            "rm -rf /logs/verifier/*; bash /tests/test.sh; cp -r /logs/verifier /out/post"
        )
        proc = subprocess.run(
            ["docker", "run", "--rm", "-v", f"{tests}:/tests:ro", "-v", f"{task / 'solution'}:/solution:ro",
             "-v", f"{out}:/out", args.image, "bash", "-c", script],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
        )
        (out / "docker.log").write_text(proc.stdout + proc.stderr, encoding="utf-8")
        if proc.returncode != 0:
            print(f"container failed ({proc.returncode}); see {out / 'docker.log'}", file=sys.stderr)
            return 2

    for phase in ("pre", "post"):
        if not (out / phase / "results.json").exists():
            print(f"no {phase}/results.json: test.sh crashed; see {out / 'docker.log'} and {out / phase}", file=sys.stderr)
            return 2
    pre, post = statuses(out / "pre/results.json"), statuses(out / "post/results.json")
    is_feature = lambda tid: tid.split("::")[1] in feature_files
    f2p = sorted(t for t, ok in post.items() if ok and is_feature(t) and not pre.get(t, False))
    p2p = sorted(t for t, ok in post.items() if ok and pre.get(t, False) and not is_feature(t) and t not in FLAKY)
    problems = {
        "regressions": sorted(t for t, ok in pre.items() if ok and not post.get(t, False)),
        "feature_failing_after_patch": sorted(t for t, ok in post.items() if is_feature(t) and not ok),
        "feature_passing_before_patch": sorted(t for t, ok in pre.items() if is_feature(t) and ok),
        "base_failures": sorted(t for t, ok in pre.items() if not ok and not is_feature(t)),
    }
    summary = {"f2p": len(f2p), "p2p": len(p2p), "pre_ids": len(pre), "post_ids": len(post),
               **{k: len(v) for k, v in problems.items()}}
    (out / "summary.json").write_text(json.dumps({**summary, "problems": problems}, indent=2), encoding="utf-8")
    print(json.dumps(summary))
    if any(problems[k] for k in ("regressions", "feature_failing_after_patch", "base_failures")) or not f2p:
        print(f"NOT WRITING LISTS: see {out / 'summary.json'}", file=sys.stderr)
        return 1
    (task / "tests/fail_to_pass.json").write_text(json.dumps(f2p, indent=1) + "\n", encoding="utf-8")
    (task / "tests/pass_to_pass.json").write_text(json.dumps(p2p, indent=1) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
