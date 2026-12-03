"""Static index of zod at BASE_COMMIT: public API, source map, tests, and what already exists upstream."""
import json
import re
import subprocess
from pathlib import Path

SRC = ["packages/zod/src/v4/classic", "packages/zod/src/v4/core", "packages/zod/src/v4/mini"]
EXPORT = re.compile(r"^export (?:declare )?(?:function|const|class|abstract class) (\w+)", re.M)
IFACE = re.compile(r"^export interface (_?Zod\w+)[^{]*\{(\}|.*?^\})", re.M | re.S)
METHOD = re.compile(r"^  (\w+)(?:<[^\n]*?>)?\(", re.M)
TEST = re.compile(r"""\b(?:describe|test|it)\(\s*["'`](.+?)["'`]""")
HEADING = re.compile(r"^#{2,3} (.+)$", re.M)


def read(p: Path) -> str:
    return p.read_text(encoding="utf-8", errors="replace")


def build(repo: Path) -> dict:
    files, api, methods, tests = {}, {}, {}, {}
    for d in SRC:
        for f in sorted((repo / d).glob("*.ts")):
            text, rel = read(f), f.relative_to(repo).as_posix()
            names = EXPORT.findall(text)
            files[rel] = {"lines": text.count("\n"), "exports": names}
            if "/core/" not in rel:
                api.setdefault(rel.split("/")[4], set()).update(names)
            for iface, body in IFACE.findall(text):
                if (m := METHOD.findall(body)):
                    methods.setdefault(iface, set()).update(m)
        for f in sorted((repo / d / "tests").glob("*.test.ts")):
            tests[f.relative_to(repo).as_posix()] = TEST.findall(read(f))
    docs = sorted((repo / "packages/docs/content").rglob("*.mdx"))
    return {
        "api": {k: sorted(v) for k, v in api.items()},
        "methods": {k: sorted(v) for k, v in sorted(methods.items())},
        "files": files,
        "tests": tests,
        "docs_headings": {p.relative_to(repo).as_posix(): HEADING.findall(read(p)) for p in docs},
        "branches": sorted(ln.split("refs/heads/")[1] for ln in subprocess.run(
            ["git", "ls-remote", "--heads", "origin"], cwd=repo, capture_output=True, text=True, check=True
        ).stdout.splitlines()),
    }


def snapshot(work: Path) -> None:
    snap = build(work / "zod")
    (work / "snapshot.json").write_text(json.dumps(snap, indent=1), encoding="utf-8")
    print({k: len(v) for k, v in snap.items()})
