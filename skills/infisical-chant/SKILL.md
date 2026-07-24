---
skill: infisical-chant
description: Drive an Infisical deployment on chant, on any Kubernetes cluster — deploy a tier, seed it, back it up, reconcile drift. The capability map for agents operating this repo.
user-invocable: true
---

# Operating infisical-chant

This repo deploys [Infisical](https://infisical.com) (self-hosted) as typed
Kubernetes infrastructure on [chant](https://intentius.io/chant). You drive
it from this repo — clone, install, then run the verbs below. Nothing in
`src/` changes between runs; two parameters do the varying:

- **`INFISICAL_TIER`** — `light` | `production` | `production-ha` (see
  `docs/tiers.md`).
- **Target** — a local k3d cluster (no cloud account) or any real
  `kubectl` context.

chant is the CLI. It also serves an MCP server (`chant serve mcp`, stdio)
exposing `build`/`lint`/`list`/`describe`/Op tools — wire it into your agent
to inspect and build the graph directly. This skill is the layer above
that: the lifecycle an Infisical operator actually runs.

## Golden paths

Pick the cheapest one that answers the question in front of you.

1. **Local (no cloud account).** `just local-up` stands up a real k3d
   cluster and applies the full stack, browsable via
   `kubectl port-forward`. `just local-down` tears it down. Use for every
   "does it work" question that doesn't need a real cluster.
2. **Light on any real cluster.** The cheapest self-contained real
   deployment — in-cluster Postgres + Redis, no autoscaling.
3. **Production / production-ha.** Autoscaling, PDB, gated lifecycle Ops.
   `INFISICAL_DB_MODE=reference-existing`/`INFISICAL_REDIS_MODE=reference-existing`
   against a managed database/cache is the recommended path here — see
   `docs/adoption.md` for why.

## Command map

| Goal | Command | Notes |
|---|---|---|
| Run the full stack locally | `just local-up` / `just local-down` | k3d, no cloud account |
| Synthesize every component | `npm run synth` | writes `dist/*.yaml` |
| Typecheck / lint / test | `just check` | run before every deploy |
| Deploy a component | `chant build src/<component> --lexicon k8s -o dist/<component>.yaml && kubectl apply -f dist/<component>.yaml` | or the generated CI component pipeline |
| Bootstrap the first admin org | `INFISICAL_SEED_ADMIN_PASSWORD=... npm run seed` | via Infisical's own API, never the DB — see Guardrails |
| Back up | `npm run backup` | `pg_dump` via `kubectl exec`, additive |
| Verify a backup restores | `npm run restore-drill` | restores to a throwaway namespace, non-destructive |
| Restore | `npm run restore` | gated cutover; see `docs/backup-restore.md` |
| Rotate `AUTH_SECRET` | `npm run rotate-auth-secret` | gated; **never** rotates `ENCRYPTION_KEY` — see Guardrails |
| Upgrade the image | `chant run infisical-upgrade-light` / `infisical-upgrade-production` | tier-gated; migrates then rolls |
| Check for drift | `npm run watch` | `kubectl diff` against fresh synth |
| Reconcile drift → PR | `npm run reconcile` | `production`/`production-ha` only, never mutates the cluster |
| Tear down | `npm run teardown` | gated, owned-only, marker-scoped namespace delete |

Discover the rest with `chant list` (entities), `chant run list` (Ops +
status), and `chant describe <component>` (effective config for one stack).

## Deploy sequence

Components deploy in dependency order:
`infisical-namespace` first, then `infisical-db`/`infisical-redis` (parallel
— both only depend on the namespace), then `infisical-migrate` (needs
`infisical-db`), then `infisical-app` (needs all three). Cross-component
values resolve via deterministic naming, not a live lookup — see
`docs/naming.md`'s "Why this project has no `stackOutput(...)`". After the
stacks are up, the app has no organization yet — **seed, then log in**.

## Adoption (bring your own infrastructure)

Every stateful/secret-bearing seam exposes `provision | reference-existing`,
set from `INFISICAL_*` env vars, with no forking of a composite:

- Database — `INFISICAL_DB_MODE`, `INFISICAL_DB_EXISTING_SECRET_NAME`
- Cache — `INFISICAL_REDIS_MODE`, `INFISICAL_REDIS_EXISTING_SECRET_NAME`
- App secrets — `INFISICAL_APP_SECRETS_MODE`, `INFISICAL_APP_EXISTING_SECRET_NAME`
- Ingress — `INFISICAL_APP_INGRESS_HOST` (unset = ClusterIP-only)

`src/examples/byo/` wires every seam to `reference-existing` at once. Full
matrix: `docs/adoption.md`.

## Guardrails

- **Seed through Infisical's own API, never direct DB writes.**
  `ops/lib/seed.ts` uses the `/api/v1/admin/bootstrap` endpoint. A direct
  write drifts from what the app believes and Infisical doesn't support it.
- **Never attempt to rotate `ENCRYPTION_KEY` in place.** It's Infisical's
  root encryption key — every stored secret is encrypted under it. Changing
  it without a data re-encryption migration (which this starter doesn't
  implement) orphans every secret in the deployment irrecoverably. Only
  `AUTH_SECRET` (the JWT signing secret) is safely rotatable —
  `npm run rotate-auth-secret` does exactly that, and only that.
- **A single-replica `provision`-mode Postgres/Redis is not highly
  available**, regardless of `INFISICAL_TIER`. For real production HA, use
  `reference-existing` against a managed database/cache — see
  `docs/adoption.md`.
- **`infisical-migrate`'s Job name is fixed** — re-running it (a re-deploy,
  `just local-up` a second time) needs the previous Job deleted first;
  `src/components/infisical-migrate.component.ts`'s CI-generated deploy step
  already does this, but a manual `kubectl apply` doesn't.
- **Run `just check` before any deploy.**
