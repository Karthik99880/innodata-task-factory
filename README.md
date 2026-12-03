# Innodata Task Factory (Track 1, zod)

Generates Harbor 0.25.x feature-development tasks from `colinhacks/zod` at `b500a2ee95134f81d74da7911d7378dd2853d042` (v4.6.7).

## Requirements
- Python 3.12+ (stdlib only)
- Git
- Claude Code CLI (`claude`), logged in. The pipeline calls `claude -p`.
- Docker and `harbor==0.25.*` for validation

## Run
```
python -m pipeline.run --stages snapshot,propose,generate --work runs/<name>
```

See `TASK_FORMAT.md` for the task folder contract and `PLAN.md` for the schedule.
