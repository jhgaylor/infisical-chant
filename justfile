# infisical-on-chant — deployment of Infisical (self-hosted) on any Kubernetes,
# built with chant. `just` with no target lists everything.

default:
    @just --list

# Install dependencies.
install:
    npm install

# Typecheck the helper, composites, and project-local lint rules.
build:
    npx tsc --noEmit

# chant lint — core k8s-lexicon rules + project-local rules in .chant/rules/.
lint:
    npx chant lint .

# Unit tests (naming helper, composites, ops script builders, lint rule).
test:
    npx vitest run

# Synthesize every component's manifests (dist/*.yaml) + the lifecycle Ops'
# worker code (dist/temporal-manifest.txt).
synth:
    npm run synth

# Everything CI-relevant.
check: build lint test

# Regenerate .github/workflows/components.yml from the discovered components
# and diff it against the committed copy — fails on drift.
github-validate:
    npx chant build --components --generate github -o .github/workflows/components.yml
    git diff --exit-code .github/workflows/components.yml

# Regenerate .gitlab/components.yml and diff against the committed copy.
gitlab-validate:
    npx chant build --components --generate gitlab -o .gitlab/components.yml
    git diff --exit-code .gitlab/components.yml

# Regenerate .forgejo/workflows/components.yml and diff against the committed copy.
forgejo-validate:
    npx chant build --components --generate forgejo -o .forgejo/workflows/components.yml
    git diff --exit-code .forgejo/workflows/components.yml

# Local run — a real k3d Kubernetes cluster in Docker, no cloud account. Needs
# Docker + k3d. See ops/infisical-local-up.op.ts.
local-up:
    npx chant run infisical-local-up

local-down:
    npx chant run infisical-local-down

# Seed the freshly-deployed instance with its first admin org via Infisical's
# own bootstrap API (never the DB directly).
seed:
    npm run seed

# Back up Postgres (pg_dump via kubectl exec) — additive, ungated.
backup:
    npm run backup

# Restore the latest backup to a throwaway namespace, assert it comes up
# healthy, delete it. Proves the backup restores. Non-destructive.
restore-drill:
    npm run restore-drill

# Gated: restore a named backup and cut the app over to it.
restore:
    npm run restore

# Gated: rotate AUTH_SECRET (safe — invalidates sessions, never touches
# ENCRYPTION_KEY, which is not safely rotatable in place — see the README).
rotate-auth-secret:
    npm run rotate-auth-secret

# One-shot drift check against the live cluster (kubectl diff).
watch:
    npm run watch

# On drift, open a cloud-to-code PR (owned-only, never mutates the cluster).
reconcile:
    npm run reconcile

# Gated, owned-only, marker-scoped teardown. No foreign deletes.
teardown:
    npm run teardown
