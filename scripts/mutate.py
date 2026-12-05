"""Applies one hand-written bug to each task's reference solution and scores it with the feature tests (no model calls).
Usage: python scripts/mutate.py <work dir with a prepared zod/> [task ...]  -> evidence/mutants/<task>.patch, summary.json"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from pipeline.generate import diff, reset, sh, vitest, write  # noqa: E402

MUTANTS = {
    "semver": ("build metadata accepts an empty identifier, so 1.2.3+ passes",
               r"(?:\+[0-9a-zA-Z-]+(?:", r"(?:\+[0-9a-zA-Z-]*(?:"),
    "number-clamp": ("equal bounds such as clamp(5, 5) are rejected",
                     "if (min > max) throw", "if (min >= max) throw"),
    "number-max-decimals": ("the exponent is ignored, so 1e-7 counts as 0 decimal places",
                            "return fractionLength - exponent <= maximum;", "return fractionLength <= maximum + exponent * 0;"),
    "object-require-one-of": ("a key set to null is treated as absent",
                              "[key] !== undefined) return;", "[key] != null) return;"),
    "one-or-many": ("array element issues get an off-by-one path index",
                    "util.prefixIssues(i, items[i].issues)", "util.prefixIssues(i + 1, items[i].issues)"),
}


def fraction(summary: str) -> float | None:
    m = re.search(r"Tests\s+(?:(\d+) failed \| )?(\d+) passed \((\d+)\)", summary)
    if m:
        return round(int(m.group(2)) / int(m.group(3)), 3)
    return 0.0 if re.search(r"Tests\s+\d+ failed \(\d+\)", summary) else None


def mutate(repo: Path, old: str, new: str) -> None:
    hits = [p for d in ("packages/zod/src", "packages/mini/src") for p in (repo / d).rglob("*.ts")
            if "/tests/" not in p.as_posix() and old in p.read_text(encoding="utf-8")]
    if len(hits) != 1 or hits[0].read_text(encoding="utf-8").count(old) != 1:
        raise RuntimeError(f"mutation target must occur exactly once: {old!r} in {hits}")
    hits[0].write_text(hits[0].read_text(encoding="utf-8").replace(old, new), encoding="utf-8", newline="\n")


def main() -> None:
    repo, out = Path(sys.argv[1]) / "zod", ROOT / "evidence/mutants"
    out.mkdir(parents=True, exist_ok=True)
    results = {}
    for name in sys.argv[2:] or MUTANTS:
        bug, old, new = MUTANTS[name]
        task, files = ROOT / "tasks" / name, ROOT / "tasks" / name / "tests/files"
        tests = {p.relative_to(files).as_posix(): p.read_text(encoding="utf-8") for p in files.rglob("*.ts")}
        reset(repo)
        if sh(f'git apply "{(task / "solution/solution.patch").resolve()}"', repo).returncode:
            raise RuntimeError(f"{name}: reference patch does not apply")
        mutate(repo, old, new)
        write(tests, repo)
        _, summary, _ = vitest(repo, tests)
        (out / f"{name}.patch").write_text(diff(repo), encoding="utf-8", newline="\n")
        results[name] = {"bug": bug, "feature_tests": summary.replace("\n", "; "), "passed_fraction": fraction(summary)}
        print(f"{name}: {results[name]['passed_fraction']} | {bug}", flush=True)
    reset(repo)
    (out / "summary.json").write_text(json.dumps(results, indent=1), encoding="utf-8")


if __name__ == "__main__":
    assert fraction("Tests  6 failed | 42 passed (48)") == 0.875
    assert fraction("Tests  48 passed (48)") == 1.0
    assert fraction("Tests  48 failed (48)") == 0.0
    if len(sys.argv) > 1:
        main()
