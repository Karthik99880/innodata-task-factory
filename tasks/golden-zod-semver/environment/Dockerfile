# syntax=docker/dockerfile:1
# zod @ v4.6.7 (b500a2ee95134f81d74da7911d7378dd2853d042), installed and built with pnpm only.
#
# Upstream at this commit declares "packageManager": "nub@0.8.3" and every package.json
# script calls `nub`. As a precaution we do not install Nub (zod's own release.yml describes
# a 2026-09-21 incident in which a stolen nubjs/nub push credential was used to publish
# packages). Nub is absent from this image, so package.json scripts (`pnpm build`,
# `pnpm test`) do not work. The direct commands below replace them; tasks' instruction.md
# carries the same commands for the agent.
FROM node:24-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@10.34.9

ARG ZOD_REPO=https://github.com/colinhacks/zod.git
ARG ZOD_COMMIT=b500a2ee95134f81d74da7911d7378dd2853d042

WORKDIR /app
# pnpm reads workspaces from pnpm-workspace.yaml, which upstream does not have (Nub uses
# package.json "workspaces"). It is git-excluded so it never shows up in a diff.
RUN git init -q \
 && git remote add origin "$ZOD_REPO" \
 && git fetch -q --depth 1 origin "$ZOD_COMMIT" \
 && git checkout -q FETCH_HEAD \
 && git config user.email "task@factory.local" && git config user.name "task-factory" \
 && printf 'packages:\n  - "packages/*"\npackageManagerStrict: false\nmanagePackageManagerVersions: false\n' > pnpm-workspace.yaml \
 && printf 'pnpm-workspace.yaml\n' >> .git/info/exclude

ENV CI=true \
    npm_config_package_manager_strict=false \
    HUSKY=0

# The lockfile is Nub-written: it records workspace peers as `zod@4.6.7` with no snapshot
# entry, so `pnpm install --frozen-lockfile` fails with ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY.
# pnpm-lock.pinned.yaml is that lockfile repaired once with
# `pnpm install --fix-lockfile --lockfile-only --ignore-scripts` (pnpm 10.34.9), so every build
# installs exactly the same versions with --frozen-lockfile. The original lockfile is then
# restored so the working tree is byte-identical to base_commit.
# --ignore-scripts skips the workspace lifecycle scripts, which all call `nub` (root
# `prepare` = husky git hooks, docs `postinstall` = fumadocs codegen); neither is needed
# by the library or its tests. pnpm 10 already blocks dependency build scripts by default.
COPY pnpm-lock.pinned.yaml /tmp/pnpm-lock.pinned.yaml
RUN cp /tmp/pnpm-lock.pinned.yaml pnpm-lock.yaml \
 && pnpm install --frozen-lockfile --ignore-scripts \
 && git checkout -- pnpm-lock.yaml

# Equivalent of `nub run build` (zod and @zod/mini), minus the cosmetic biome reformat.
RUN cd /app/packages/zod \
 && pnpm --reporter=silent exec zshy --project tsconfig.build.json \
 && node ../../scripts/write-stub-package-jsons.ts \
 && cd /app/packages/mini \
 && pnpm --reporter=silent exec zshy --project tsconfig.build.json \
 && cd /app \
 && test -z "$(git status --porcelain)"
