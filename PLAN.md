# Innodata AI Hackathon — Track 1: Coding Task Factory (zod)

Deadline: **Sun 6 Dec 2026, 11:55 PM IST** (submission module). Team "Vydhyo": Karthik B, Dheeraj, Karthik Vallala (leader).
Target: aim to submit by **6 Dec 6 PM**, keep the last hours as buffer.

## What we build

A pipeline that reads `colinhacks/zod` at a fixed commit and emits **≥5 feature-development tasks** as Harbor 0.25.x packages, each proven by Harbor `nop` = 0.0 and `oracle` = 1.0.

- Base: zod `v4.6.7` = `b500a2ee95134f81d74da7911d7378dd2853d042` (must build + pass tests in Docker first; fall back to v4.6.6 if not).
- Pipeline language: Python (Harbor is Python). Tasks run in zod's own toolchain: Node, pnpm, vitest.
- Rules: features only (no bug fixes), must not already exist upstream, 5 tasks differing in behaviour, no network/credentials in tests.

### Task package (one folder per task)
```
<task>/
  instruction.md        # only file the AI under test sees
  task.toml             # metadata, base_commit (40 chars), repo, license
  environment/Dockerfile# zod at base_commit, pnpm install && pnpm build
  solution/solve.sh     # applies solution/feature.patch
  tests/test.sh         # runs vitest, writes /logs/verifier/reward.txt
  tests/<feature>.test.ts
  tests/fail_to_pass.json  tests/pass_to_pass.json
```
Reward: any regression fails → 0; else share of feature tests passing.

### Pipeline stages
1. **Snapshot**: clone at base commit and index the source, public API and existing tests.
2. **Propose**: the LLM suggests about 12 feature ideas grounded in the code. Drop any that already exist upstream (grep the source and changelog), then pick the 5 that differ most in behaviour.
3. **Generate**: for each idea, produce the solution patch, new vitest tests and instruction.md.
4. **Validate**: run in Docker. Without the patch the new tests must fail and the existing ones pass; with the patch everything passes. Then run `harbor run -a nop` and `-a oracle`.
5. **Repair**: on failure, feed the logs back to the generator, up to 3 tries. Each fix is logged.
6. **Mutation check**: break the solution on purpose and confirm the tests catch it.
7. **Package**: write the Harbor folders, f2p/p2p JSON and a validation report.

### Environment finding (showcase in the tech doc and deck)
- **What's broken upstream:**
  - At v4.6.7, zod's declared package manager is `nub@0.8.3`. We avoided it as a precaution: zod's `release.yml` records a 2026-09-21 incident where a stolen nubjs/nub push credential was used to publish packages. Cite that workflow comment and don't claim nub@0.8.3 itself is compromised.
  - Every `package.json` script calls `nub`, so `pnpm build` and `pnpm test` fail with "nub: not found".
  - It has no pnpm workspace file.
  - Its lockfile fails `--frozen-lockfile`.
- **Our fix:** a reproducible build with **pnpm only**:
  - the workspace file is written and git-excluded
  - the lockfile is restored after install
  - `git status` is clean
- **Result:** 8323/8323 tests green.
- **Kept out of p2p:** tests that only exercise the toolchain (resolution/attw, docs).
- **Test ID:** `<project>::<file>::<fullName>`. Each feature must pass in both the `zod` and `compile-mode` projects.

## Owners

| Area | Owner |
|---|---|
| Pipeline: snapshot, propose, generate, repair, package, prompts, variation filter | Karthik B (+ Claude) |
| Docker + Harbor: zod Dockerfile, test.sh/reward, nop/oracle runner, f2p/p2p from vitest JSON, mutation harness, judge-repro run | Dheeraj (has Docker) |
| Submission: deck from template, tech doc, video demo, form | Karthik V (leader), with both |

**Interface between owners** = the task folder above. Karthik writes folders; Dheeraj's `validate.py <task_dir>` returns pass/fail + logs as JSON.

## Day-by-day

**Wed 2 Dec (today)**
- [ ] Dheeraj: install `harbor==0.25.*`; Dockerfile for zod at `b500a2e`; `pnpm install && pnpm build && vitest` green in the container
- [ ] Together: one hand-made golden task that passes harbor nop=0.0 / oracle=1.0, which freezes the format
- [ ] Karthik: repo skeleton, LLM client, snapshot + propose stages
- [ ] Karthik: install Docker Desktop (WSL2) on Windows, since it isn't installed here
- Model: Claude via the organizer-provided Claude Code subscription (the idea deck already says so)

**Thu 3 Dec**: off, nobody works.

**Fri 4 Dec**
- [ ] Dheeraj: `validate.py` (pre/post patch run, f2p/p2p extraction, harbor nop/oracle wrapper)
- [ ] Karthik: generate stage producing folders in the golden format
- [ ] End-to-end: pipeline → validate → repair loop; first machine-generated tasks validated
- [ ] Dheeraj: mutation harness

**Sat 5 Dec**
- [ ] Generate 8–10 tasks and keep the best 5–7 that pass; review the variation by hand
- [ ] Collect validation evidence: harbor logs, metrics table, failure cases, manual fixes
- [ ] Clean-machine run: fresh clone → README steps → tasks validate (Dheeraj)

**Sun 6 Dec**
- [ ] Tech doc: design, assumptions, reused parts, models/tools declared, variation strategy
- [ ] Walkthrough video (end-to-end run)
- [ ] Deck from template: https://docs.google.com/presentation/d/1fXZJ86GvJ-UnR4C7CkeWoTnzNqC7-gznV7efty8Su50
- [ ] Submit on dashboard by 6 PM

## Submission checklist
- [ ] Runnable source + setup instructions
- [ ] Sample task packages tagged to base commit
- [ ] Validation evidence (nop/oracle logs, metrics, failures, manual fixes, mutation results)
- [ ] Technical explanation (declare every model/tool used)
- [ ] Walkthrough demo video

## Judging (public page)
Working implementation 25 · Accuracy & validation 25 · Meaningful variation 20 · Originality & engineering 15 · Impact & clarity 15.
Judges re-run us in standard Docker, so automated reliability counts for more than hand-fixed output.

## Sources
- Guide: https://docs.google.com/document/d/1dk_C057AJFQsL5UzmNZ1YoQB7AWSml7go0NUrX-UrCM
- Harbor docs: https://docs.harborframework.com/ (task format, `harbor task init`, examples/tasks/hello-world, adapters/swebench)
- Repo: https://github.com/colinhacks/zod
