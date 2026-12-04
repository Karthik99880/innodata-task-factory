# Innodata Task Factory (Track 1, zod)

Generates Harbor 0.25.x feature-development tasks from `colinhacks/zod` at `b500a2ee95134f81d74da7911d7378dd2853d042` (v4.6.7).

## Requirements
- Python 3.12+ (stdlib only)
- Git
- Claude Code CLI (`claude`), logged in. The pipeline calls `claude -p`.
- Docker and `harbor==0.25.*` for validation

## Setup
```
python3 -m venv .venv && .venv/bin/pip install 'harbor==0.25.*'
docker build -t zod-base:4.6.7 docker/zod-base
```

## Generate tasks
```
.venv/bin/python -m pipeline.run --stages snapshot,propose,generate --work runs/<name>
```

## Validate a task
```
.venv/bin/harbor run -p tasks/<task> -a nop -k 1 -o runs/<task>-nop --no-delete -y
.venv/bin/harbor run -p tasks/<task> -a oracle -k 1 -o runs/<task>-oracle --no-delete -y
.venv/bin/python scripts/derive_lists.py tasks/<task>
```
nop must score 0.0 and oracle 1.0. `derive_lists.py` rebuilds `tests/fail_to_pass.json` and `tests/pass_to_pass.json`.

See `TASK_FORMAT.md` for the task folder contract and `PLAN.md` for the schedule.
