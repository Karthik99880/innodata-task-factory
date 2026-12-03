"""Coding Task Factory: zod at a pinned commit -> validated Harbor task packages.

  python -m pipeline.run [--stages snapshot,propose,generate] [--work runs/<name>]
"""
import argparse
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPO_URL = "https://github.com/colinhacks/zod.git"
BASE_COMMIT = "b500a2ee95134f81d74da7911d7378dd2853d042"


def checkout(work: Path) -> Path:
    """Local clone of zod at BASE_COMMIT, reused across runs."""
    repo = work / "zod"
    if not (repo / ".git").exists():
        repo.mkdir(parents=True, exist_ok=True)
        for cmd in (["git", "init", "-q"], ["git", "remote", "add", "origin", REPO_URL],
                    ["git", "fetch", "-q", "--depth", "1", "origin", BASE_COMMIT], ["git", "checkout", "-q", "FETCH_HEAD"]):
            subprocess.run(cmd, cwd=repo, check=True)
    return repo


def snapshot(work: Path) -> None:
    raise NotImplementedError("step 2: index source, public API and existing tests")


def propose(work: Path) -> None:
    raise NotImplementedError("step 3: ~12 grounded ideas, drop existing-upstream, pick 5 most distinct")


def generate(work: Path) -> None:
    raise NotImplementedError("step 4: patch + feature tests + instruction.md in the golden format")


STAGES = {"snapshot": snapshot, "propose": propose, "generate": generate}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stages", default=",".join(STAGES))
    ap.add_argument("--work", type=Path, default=ROOT / "runs" / "default")
    args = ap.parse_args()
    args.work.mkdir(parents=True, exist_ok=True)
    checkout(args.work)
    for name in args.stages.split(","):
        print(f"== {name}")
        STAGES[name](args.work)


if __name__ == "__main__":
    main()
