# Innodata Task Factory (Track 1, zod)

Generates Harbor 0.25.x feature-development tasks from `colinhacks/zod` at `b500a2ee95134f81d74da7911d7378dd2853d042` (v4.6.7).

## Requirements
- Python 3.12+ (stdlib only), Git, Node 24 (pnpm 10.34.9 is fetched with `npx`)
- A coding-agent CLI, logged in:
  - Codex CLI (`codex`, the default), pinned to `gpt-6.1-terra` in `pipeline/llm.py`
  - or Claude Code (`claude`), selected with `LLM=claude`
- Docker and `harbor==0.25.*` for validation

## Setup
```
python3 -m venv .venv && .venv/bin/pip install 'harbor==0.25.*'
docker build -t zod-base:4.6.7 docker/zod-base
```

## Pipeline
| Stage | Output | What it does |
|---|---|---|
| `snapshot` | `<work>/snapshot.json` | Indexes zod: public API, interface methods, source files, test names, docs headings, upstream branches |
| `propose` | `<work>/proposals.json` | Asks the model for feature ideas grounded in the snapshot, drops ideas zod already has, and picks the most diverse ones |
| `generate` | `tasks/<id>/` | For each feature in `features.json`, runs the steps below |

The `generate` stage, for each feature:
1. A read-only agent writes `instruction.md` and the hidden classic and mini tests.
2. The tests must fail on plain zod; otherwise the feature is rejected.
3. A second agent writes the reference solution in a local zod workspace.
4. The pipeline runs the feature tests and the full zod suite itself. It sends any failures, unhandled type errors or bundle-size overruns back to the agent, for up to 2 repair rounds.
5. Only a fully clean feature is packaged into `tasks/<id>` (template, environment, `solution.patch`, `tests/files`).

`features.json` is the curated feature list: `propose` suggests, and a human picks.

## Generate tasks
```
.venv/bin/python -m pipeline.run --stages snapshot,propose,generate --work runs/<name>
FEATURES=semver,number-clamp .venv/bin/python -m pipeline.run --stages generate --work runs/<name>
```
- `FEATURES` limits the run to the listed ids.
- Features that already have a `tasks/<id>` folder are skipped, so a rerun resumes. Delete the folder to regenerate it.
- Saved specs and solutions in `<work>/gen/<id>/` (`spec.json`, `solution.patch`, `report.json`) are reused, so a rerun only repairs.
- `report.json` holds the outcome of every step for that feature.
- On Windows, keep `--work` outside OneDrive (for example `C:/Users/<you>/tf-work`). Codex's sandbox cannot grant write access inside synced folders.
- `<work>/baseline.txt` lists tests that already fail on the host before any change. On Windows these are the 8 bundle and treeshake tests that pass in Docker. Those tests are ignored when checking for regressions.

## Validate
All tasks, in Docker (derive lists, then nop, then oracle, then a summary):
```
bash scripts/validate_all.sh            # or: bash scripts/validate_all.sh tasks/semver
```
The summary is written to `runs/validate/summary.txt`. Every line must read `nop=0 … oracle=1`.

One task by hand:
```
.venv/bin/python scripts/derive_lists.py tasks/<task>
.venv/bin/harbor run -p tasks/<task> -a nop -k 1 -o runs/<task>-nop --no-delete -y
.venv/bin/harbor run -p tasks/<task> -a oracle -k 1 -o runs/<task>-oracle --no-delete -y
```
`derive_lists.py` fills `tests/fail_to_pass.json` and `tests/pass_to_pass.json`, which generate leaves empty. Run it first, because the grader scores 0 while the f2p list is empty.

## Tasks
| Task | Feature | Origin |
|---|---|---|
| `golden-zod-semver` | `z.semver()` string format | hand-written reference |
| `semver` | `z.semver()` string format | generated |
| `object-require-one-of` | `.requireOneOf(keys)`: at least one of the listed keys must be present | generated |
| `number-max-decimals` | `.maxDecimals(n)` on numbers | generated |
| `one-or-many` | `z.oneOrMany(schema)`: accepts a value or an array of values, always outputs an array | generated |
| `number-clamp` | `.clamp(min, max)`: moves out-of-range numbers into range instead of rejecting them | generated |

Rejected by the pipeline:
- `max-issues` (stop after N issues)
- `redact` (mask sensitive inputs in issues)

Both need code in zod's core parse path, which every bundle includes. Their bundles stayed over zod's gzip budgets (`packages/treeshake/bundle-size.test.ts`) after repairs: max-issues by 79 to 127 bytes, redact by 2 to 3 bytes. Those budgets cannot change, because the verifier restores all tests. `scripts/shrink_redact.py` is the measured repair attempt for redact.

See `TASK_FORMAT.md` for the task folder contract and `PLAN.md` for the schedule.
