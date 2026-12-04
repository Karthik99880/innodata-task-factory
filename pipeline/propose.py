"""Ask Claude for feature ideas grounded in the snapshot, drop ones zod already has, keep the 5 most distinct."""
import json
import re
from pathlib import Path

from pipeline.llm import ask

CATEGORIES = ["string-format", "number", "array", "object", "record", "error-reporting", "parse-control",
              "transform", "metadata", "other"]
IDEA = {
    "type": "object",
    "required": ["id", "api", "identifiers", "category", "summary", "behavior", "edge_cases", "files", "mini"],
    "properties": {
        "id": {"type": "string", "pattern": "^[a-z0-9-]+$"},
        "api": {"type": "string"},
        "identifiers": {"type": "array", "items": {"type": "string"}},
        "category": {"enum": CATEGORIES},
        "summary": {"type": "string"},
        "behavior": {"type": "array", "items": {"type": "string"}},
        "edge_cases": {"type": "array", "items": {"type": "string"}},
        "files": {"type": "array", "items": {"type": "string"}},
        "mini": {"type": "string"},
    },
}
SCHEMA = {"type": "object", "required": ["ideas"], "properties": {"ideas": {"type": "array", "items": IDEA}}}

PROMPT = """You are designing feature tasks for zod v4.6.7 (TypeScript schema validation). Each task asks a coding agent to
add ONE new, user-visible feature that zod does not have, verified by hidden vitest tests.

Rules:
- A new capability, not a bug fix, refactor, rename, docs or performance change.
- Must not exist in zod already: not in the API, interface methods, docs headings or branch names below.
- Implementable in classic AND mini, touching only packages/zod/src and packages/mini/src, in 50-400 lines.
- Deterministic and testable through the public API (parse/safeParse results, issue codes, paths, messages, types).
- No new dependencies, no network, no timing. Avoid new regex-heavy formats (zod checks every built-in regex for ReDoS).
- Ideas must differ in mechanism, not only in name: spread them across categories.

Propose {n} ideas, best first.

== Public API (classic) ==
{classic}
== Public API (mini) ==
{mini}
== Interface methods ==
{methods}
== Docs headings ==
{docs}
== Branches (features in progress or merged upstream) ==
{branches}
== Source files (lines) ==
{files}
== Test files ==
{tests}
"""


def words(s: str) -> set[str]:
    return {w.lower() for w in re.findall(r"[A-Za-z][a-z0-9]*", s)}


def check(idea: dict, snap: dict) -> tuple[str, str]:
    """('drop'|'flag'|'ok', reason): drop on an existing API/method/branch, flag on a test/doc mention."""
    existing = {n.lower() for v in snap["api"].values() for n in v} | {m.lower() for v in snap["methods"].values() for m in v}
    for ident in idea["identifiers"]:
        name = ident.split(".")[-1].strip("()").lower()
        if name in existing:
            return "drop", f"'{name}' already in the API"
        for b in snap["branches"]:
            if name in b.lower().replace("-", "").replace("_", ""):
                return "drop", f"'{name}' matches branch {b}"
        for f, names in snap["tests"].items():
            if any(re.search(rf"\b{re.escape(name)}\b", t, re.I) for t in names):
                return "flag", f"'{name}' appears in a test name in {f.rsplit('/', 1)[-1]}"
    return "ok", ""


def select(ideas: list[dict], k: int = 5) -> list[dict]:
    """Greedy: best-ranked clean idea per category, then flagged ones, then fill from the rest."""
    pool = [i for i in ideas if i["status"] == "ok"] + [i for i in ideas if i["status"] == "flag"]
    picked, seen = [], set()
    for i in pool:
        if i["category"] not in seen and len(picked) < k:
            picked.append(i)
            seen.add(i["category"])
    picked += [i for i in pool if i not in picked][: k - len(picked)]
    return picked


def propose(work: Path, n: int = 12, model: str = "opus") -> None:
    snap = json.loads((work / "snapshot.json").read_text(encoding="utf-8"))
    prompt = PROMPT.format(
        n=n, classic=", ".join(snap["api"]["classic"]), mini=", ".join(snap["api"]["mini"]),
        methods="\n".join(f"{k}: {', '.join(v)}" for k, v in snap["methods"].items()),
        docs="\n".join(f"{k.rsplit('/', 1)[-1]}: {'; '.join(v)}" for k, v in snap["docs_headings"].items()),
        branches=", ".join(snap["branches"]),
        files="\n".join(f"{k} ({v['lines']})" for k, v in snap["files"].items()),
        tests=", ".join(k.rsplit("/", 1)[-1] for k in snap["tests"]),
    )
    ideas = ask(prompt, model=model, schema=SCHEMA)["ideas"]
    for i in ideas:
        i["status"], i["reason"] = check(i, snap)
    picked = select(ideas)
    (work / "proposals.json").write_text(json.dumps({"ideas": ideas, "selected": [i["id"] for i in picked]}, indent=1),
                                         encoding="utf-8")
    for i in ideas:
        mark = "*" if i in picked else " "
        print(f"{mark} {i['status']:4} {i['category']:15} {i['id']:28} {i['reason']}")


if __name__ == "__main__":
    snap = {"api": {"classic": ["email", "slugify"]}, "methods": {"ZodArray": ["min"]},
            "branches": ["abort-early-option"], "tests": {"a/array.test.ts": ["// passing unique validation"]}}
    assert check({"identifiers": ["z.email()"]}, snap)[0] == "drop"
    assert check({"identifiers": ["abortEarly"]}, snap)[0] == "drop"
    assert check({"identifiers": [".unique()"]}, snap)[0] == "flag"
    assert check({"identifiers": ["maxIssues"]}, snap)[0] == "ok"
    ideas = [{"id": str(n), "category": c, "status": s} for n, (c, s) in
             enumerate([("array", "ok"), ("array", "ok"), ("object", "flag"), ("record", "ok")])]
    assert [i["id"] for i in select(ideas, 3)] == ["0", "3", "2"]
    print("ok")
