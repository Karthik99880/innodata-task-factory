# syntax=docker/dockerfile:1
# zod v4.6.7 with pnpm only (no nub); pnpm-lock.pinned.yaml is the repaired lockfile. Rationale: TASK_FORMAT.md.
FROM node:24-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@10.34.9

ARG ZOD_REPO=https://github.com/colinhacks/zod.git
ARG ZOD_COMMIT=b500a2ee95134f81d74da7911d7378dd2853d042

WORKDIR /app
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

COPY pnpm-lock.pinned.yaml /tmp/pnpm-lock.pinned.yaml
RUN cp /tmp/pnpm-lock.pinned.yaml pnpm-lock.yaml \
 && pnpm install --frozen-lockfile --ignore-scripts \
 && git checkout -- pnpm-lock.yaml

RUN cd /app/packages/zod \
 && pnpm --reporter=silent exec zshy --project tsconfig.build.json \
 && node ../../scripts/write-stub-package-jsons.ts \
 && cd /app/packages/mini \
 && pnpm --reporter=silent exec zshy --project tsconfig.build.json \
 && cd /app \
 && test -z "$(git status --porcelain)"
