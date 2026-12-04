#!/bin/bash
# Reference solution: apply the feature patch to the repository at /app.
set -euo pipefail
cd /app
git apply --whitespace=nowarn /solution/solution.patch
git status --short
