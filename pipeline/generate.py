"""Per feature in features.json: Claude writes instruction + hidden tests, then a reference solution in a local zod
workspace; the result is packaged as tasks/<id>. Existing task folders are skipped, so reruns resume."""
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

from pipeline.llm import ask

ROOT = Path(__file__).resolve().parent.parent
GOLDEN = ROOT / "tasks/golden-zod-semver"
PNPM = "npx -y pnpm@10.34.9"
ENV = {"CI": "true", "npm_config_package_manager_strict": "false", "HUSKY": "0"}
SOURCE = ["packages/zod/src", "packages/mini/src", ":(glob,exclude)packages/*/src/**/tests/**"]
PROJECTS = "--project zod --project compile-mode --project @zod/mini"
VITEST = "node node_modules/vitest/vitest.mjs"
ZSHY = "node ../../node_modules/zshy/dist/index.cjs --project tsconfig.build.json"
REBUILD = f"(cd packages/zod && {ZSHY} && node ../../scripts/write-stub-package-jsons.ts) && (cd packages/mini && {ZSHY})"

SPEC = {
    "type": "object",
    "required": ["title", "description", "difficulty", "instruction", "classic_test", "mini_test"],
    "properties": {
        "title": {"type": "string"}, "description": {"type": "string"},
        "difficulty": {"enum": ["easy", "medium", "hard"]},
        "instruction": {"type": "string"}, "classic_test": {"type": "string"}, "mini_test": {"type": "string"},
    },
}

SPEC_PROMPT = """You are writing one feature task for a coding-agent benchmark on zod v4.6.7 (TypeScript schema
validation). Your working directory is the zod repository at the base commit, without the feature. Read the code you
need (packages/zod/src/v4/core/schemas.ts, checks.ts, parse.ts, classic/schemas.ts, mini/schemas.ts, existing tests) so
that every name, message, issue code and type you specify matches how zod really behaves.

Feature:
{feature}

Return:
- title: "Add ..." in one line. description: one sentence. difficulty: easy, medium or hard.
- instruction: the markdown body of instruction.md, without the H1 title and without any build/test section (both are
  added for you). Match the structure and precision of the example below: an intro paragraph, "## Required behaviour"
  with subsections, "## Constraints". State every fact the tests check (export names, signatures, exact messages, issue
  codes and fields, paths, outputs, types, ordering). An agent that follows only the instruction must pass every test.
- classic_test: vitest file packages/zod/src/v4/classic/tests/{id}.test.ts, `import * as z from "zod/v4";`.
  12-20 focused tests, one behaviour each (partial solutions earn partial credit): normal use, every edge case, the
  error shapes, and expectTypeOf checks wherever the instruction specifies types.
- mini_test: vitest file packages/zod/src/v4/mini/tests/{id}.test.ts, `import * as z from "zod/mini";`, 5-10 tests.

Test rules:
- Only test what the instruction states. zod/mini has no default locale (its messages are "Invalid input"), so test
  issue codes and fields there, not default messages.
- No console.* (it throws), timers, network, randomness or snapshot files.
- Use only long-established JS APIs in tests (no Object.hasOwn, Array.prototype.at, structuredClone): the typecheck
  project's lib is older than the runtime.
- Every test must fail on the base commit and pass with a correct implementation, under both the zod and compile-mode
  vitest projects.
- Never require new locale keys (a parity test needs every locale to translate every en key) or regexes that can
  backtrack catastrophically (a ReDoS test checks every exported pattern).

Example instruction, for a different feature:
{example}

Example test style:
{example_test}
"""

IMPL_PROMPT = """Implement this feature in the zod v4.6.7 repository in your working directory (a pnpm workspace).

{instruction}

Its hidden tests are already in place: {tests}. Do not edit them or any other test file; make them pass.

Rules:
- Change only non-test source under packages/zod/src and packages/mini/src. No new dependencies and no edits to
  package.json, configs, scripts or locale files (core/tests/locales/parity.test.ts needs every locale to translate
  every en key).
- Follow zod's existing patterns for similar checks, formats, methods and parse options in core, classic and mini.
- No console output.

Commands, from the repository root. Use exactly these forms: npx and pnpm cannot reach their cache in this sandbox.
- Feature tests: node node_modules/vitest/vitest.mjs run {projects} {tests}
- Rebuild: (cd packages/zod && node ../../node_modules/zshy/dist/index.cjs --project tsconfig.build.json && node ../../scripts/write-stub-package-jsons.ts) && (cd packages/mini && node ../../node_modules/zshy/dist/index.cjs --project tsconfig.build.json)
- Full run, once the feature tests pass: rebuild, then node node_modules/vitest/vitest.mjs run {projects} --project @zod/treeshaking
  Failures already present before your change: {baseline}

Keep going until the feature tests pass; if a command is refused, find another way. Finish when the feature tests pass and the full run has no new failures. If a test contradicts the instruction, name it
in your final message instead of editing it.
"""


REPAIR_PROMPT = """Your implementation of the feature below has the problems listed. Fix the source under
packages/zod/src and packages/mini/src so the feature tests and every existing zod test pass with no type errors
(vitest typechecks the whole project, and any unhandled error fails the run). Do not edit any test file. Vitest cannot
run inside this sandbox, so the problems and their output are given below.

Feature:
{instruction}

Problems:
{failures}

Vitest output (truncated):
{output}
"""


def sh(cmd: str, repo: Path) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, shell=True, cwd=repo, env=os.environ | ENV, capture_output=True, text=True,
                          encoding="utf-8", errors="replace")


def prepare(repo: Path) -> None:
    if (repo / "node_modules").exists():
        return
    (repo / "pnpm-workspace.yaml").write_text(
        'packages:\n  - "packages/*"\npackageManagerStrict: false\nmanagePackageManagerVersions: false\n')
    with open(repo / ".git/info/exclude", "a") as f:
        f.write("pnpm-workspace.yaml\n")
    shutil.copy(ROOT / "docker/zod-base/pnpm-lock.pinned.yaml", repo / "pnpm-lock.yaml")
    r = sh(f"{PNPM} install --frozen-lockfile --ignore-scripts && git checkout -- pnpm-lock.yaml", repo)
    if r.returncode:
        raise RuntimeError(r.stdout[-2000:] + r.stderr[-2000:])


def reset(repo: Path) -> None:
    sh("git checkout -q -- . && git clean -fdq", repo)


def run_vitest(repo: Path, args: str) -> tuple[int, str]:
    r = sh(f"{VITEST} run {PROJECTS} {args}", repo)
    return r.returncode, re.sub(r"\x1b\[[0-9;]*m", "", r.stdout + r.stderr)


def excerpt(out: str) -> str:
    starts = [i for i in (out.find("Unhandled Errors"), out.find("Failed Tests")) if i >= 0]
    return out[min(starts):][:12000] if starts else out[-4000:]


def vitest(repo: Path, tests: dict) -> tuple[int, str, str]:
    rc, out = run_vitest(repo, " ".join(tests))
    return rc, "\n".join(ln.strip() for ln in out.splitlines() if re.match(r"\s*(Test Files|Tests) ", ln)), out


def regressions(repo: Path, baseline: set) -> tuple[list, str]:
    sh(REBUILD, repo)
    _, out = run_vitest(repo, "--project @zod/treeshaking")
    fails = sorted({ln[7:].strip() for ln in out.splitlines() if ln.startswith(" FAIL  ")} - baseline)
    if "Unhandled Errors" in out:
        fails += [f"unhandled {m}" for m in re.findall(r"^(\w*Error: .+)$", out[out.find("Unhandled Errors"):], re.M)][:20]
    return fails, excerpt(out) if fails else ""


def diff(repo: Path) -> str:
    sh("git add -A -- " + " ".join(f'"{p}"' for p in SOURCE), repo)
    patch = sh("git diff --cached -- " + " ".join(f'"{p}"' for p in SOURCE), repo).stdout
    sh("git reset -q", repo)
    return patch


def write(files: dict, base: Path) -> None:
    for rel, text in files.items():
        (base / rel).parent.mkdir(parents=True, exist_ok=True)
        (base / rel).write_text(text, encoding="utf-8", newline="\n")


def package(feat: dict, spec: dict, tests: dict, patch: str) -> Path:
    task = ROOT / "tasks" / feat["id"]
    shutil.copytree(ROOT / "template", task)
    footer = (task / "instruction-footer.md").read_text(encoding="utf-8")
    (task / "instruction-footer.md").unlink()
    shutil.copytree(ROOT / "docker/zod-base", task / "environment")
    toml = (GOLDEN / "task.toml").read_text(encoding="utf-8")
    for old, new in [(r'name = ".*"', f'name = "vydhyo/zod-{feat["id"]}"'),
                     (r'description = ".*"', f'description = {json.dumps(spec["description"])}'),
                     (r'"string-format", "golden"', f'"{feat["category"]}"'),
                     (r'origin = ".*"', 'origin = "generated/task-factory"'),
                     (r'difficulty = ".*"', f'difficulty = "{spec["difficulty"]}"')]:
        toml = re.sub(old, lambda _: new, toml, count=1)
    write({"task.toml": toml, "instruction.md": f"# {spec['title']}\n\n{spec['instruction'].strip()}\n{footer}",
           "solution/solution.patch": patch, "tests/fail_to_pass.json": "[]\n", "tests/pass_to_pass.json": "[]\n",
           **{f"tests/files/{k}": v for k, v in tests.items()}}, task)
    return task


def build(feat: dict, repo: Path, out: Path, baseline: str) -> dict:
    fid, report = feat["id"], {"id": feat["id"]}
    if (out / "spec.json").exists():
        spec = json.loads((out / "spec.json").read_text(encoding="utf-8"))
    else:
        example = (GOLDEN / "instruction.md").read_text(encoding="utf-8").split("## How to build")[0]
        example_test = (GOLDEN / "tests/files/packages/zod/src/v4/classic/tests/semver.test.ts").read_text(encoding="utf-8")
        spec = ask(SPEC_PROMPT.format(feature=json.dumps(feat, indent=1), id=fid, example=example,
                                      example_test=example_test[:2500]),
                   model="opus", schema=SPEC, cwd=str(repo), tools="Read,Grep,Glob", max_turns=40, timeout=1800)
        (out / "spec.json").write_text(json.dumps(spec, indent=1), encoding="utf-8")
    tests = {f"packages/zod/src/v4/classic/tests/{fid}.test.ts": spec["classic_test"],
             f"packages/zod/src/v4/mini/tests/{fid}.test.ts": spec["mini_test"]}
    write(tests, repo)
    report["base_rc"], report["base"], _ = vitest(repo, tests)
    if report["base_rc"] == 0:
        report["status"] = "tests pass without the feature"
        return report
    saved = out / "solution.patch"
    if saved.exists() and saved.stat().st_size:
        sh(f'git apply --whitespace=nowarn "{saved.resolve()}"', repo)
    else:
        report["agent"] = ask(IMPL_PROMPT.format(instruction=spec["instruction"], tests=" ".join(tests), pnpm=PNPM,
                                                 projects=PROJECTS, baseline=baseline),
                              model="opus", cwd=str(repo), tools="Read,Edit,Write,Glob,Grep,Bash", max_turns=200,
                              timeout=5400)
    for attempt in range(3):
        write(tests, repo)
        report["after_rc"], report["after"], out = vitest(repo, tests)
        patch = diff(repo)
        saved.write_text(patch, encoding="utf-8", newline="\n")
        if not patch:
            report["status"] = "the agent changed no source"
            return report
        if report["after_rc"]:
            report["problems"], output = ["feature tests: " + report["after"].replace("\n", "; ")], excerpt(out)
        else:
            report["problems"], output = regressions(repo, set(baseline.splitlines()))
        if not report["problems"] or attempt == 2:
            break
        report[f"repair{attempt + 1}"] = ask(REPAIR_PROMPT.format(
            instruction=spec["instruction"], failures="\n".join(report["problems"]), output=output),
            cwd=str(repo), tools="Read,Edit,Write,Glob,Grep,Bash", timeout=3600)
    if report["problems"]:
        report["status"] = "unresolved: " + "; ".join(report["problems"])[:600]
        return report
    report["status"], report["task"] = "packaged", str(package(feat, spec, tests, patch).relative_to(ROOT))
    return report


def generate(work: Path) -> None:
    repo = work / "zod"
    prepare(repo)
    baseline = (work / "baseline.txt").read_text(encoding="utf-8") if (work / "baseline.txt").exists() else "none"
    only = os.environ.get("FEATURES", "").split(",")
    for feat in json.loads((ROOT / "features.json").read_text(encoding="utf-8")):
        if only != [""] and feat["id"] not in only:
            continue
        if (ROOT / "tasks" / feat["id"]).exists():
            print(f"skip {feat['id']}: tasks/{feat['id']} exists")
            continue
        out = work / "gen" / feat["id"]
        out.mkdir(parents=True, exist_ok=True)
        reset(repo)
        try:
            report = build(feat, repo, out, baseline)
        except Exception as e:
            report = {"id": feat["id"], "status": f"error: {e}"[:3000]}
        finally:
            reset(repo)
        (out / "report.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
        print(f"{feat['id']}: {report['status']}")
