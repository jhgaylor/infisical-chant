# Adoption — bring your own infrastructure

Every referenceable piece exposes `provision | reference-existing`, set from
environment variables, with **no forking of a composite** — the same
adoption philosophy [loomster](https://github.com/INTENTIUS/loomster) uses
for Loom-on-AWS. `src/examples/byo/` is a runnable example exercising every
seam below at once.

## Seam matrix

| Seam | Env var | `provision` (default) | `reference-existing` |
|---|---|---|---|
| `infisical-db` data | `INFISICAL_DB_MODE` | In-cluster single-replica Postgres StatefulSet | Points at `INFISICAL_DB_EXISTING_SECRET_NAME` (a pre-existing Secret holding the connection URI — e.g. synced by External Secrets Operator from RDS/Cloud SQL/Azure Database for PostgreSQL) |
| `infisical-redis` data | `INFISICAL_REDIS_MODE` | In-cluster single-replica Redis StatefulSet | Points at `INFISICAL_REDIS_EXISTING_SECRET_NAME` (a managed Redis URL — Elasticache/Memorystore/Azure Cache) |
| `infisical-app` secrets | `INFISICAL_APP_SECRETS_MODE` | `generate` — a Secret this repo creates from `ENCRYPTION_KEY`/`AUTH_SECRET` env vars | `reference-existing` — points at `INFISICAL_APP_EXISTING_SECRET_NAME` (an operator-managed Secret: External Secrets Operator, Sealed Secrets, SOPS) |
| `infisical-app` ingress | `INFISICAL_APP_INGRESS_HOST` | Unset — ClusterIP-only, no Ingress | Set — emits a plain `networking.k8s.io/v1` Ingress (see below for cloud-managed alternatives) |

## Why `reference-existing` is recommended for real production

`infisical-db`/`infisical-redis`'s `provision` mode is a single StatefulSet
replica — good for `light`/local dev, not highly available at any tier (see
`docs/tiers.md`). `INFISICAL_APP_SECRETS_MODE=reference-existing` is
recommended for the same reason a database secret shouldn't live in this
repo's own env vars: `ENCRYPTION_KEY` is Infisical's root encryption key,
with **no safe in-place rotation** once real secrets exist under it (every
stored value is encrypted with it; changing the key without a
data-re-encryption migration Infisical itself would need to run orphans
every secret). A real secret manager (synced in via External Secrets
Operator, Sealed Secrets, or SOPS) is the place for a value with that
blast radius, not a CI env var.

## Swapping in a cloud-managed Ingress

`infisical-app`'s own Ingress (`src/composites/infisical-app.ts`) is
deliberately a plain, cloud-agnostic `networking.k8s.io/v1` Ingress with no
provider annotations — correct for any ingress controller (nginx, Traefik,
HAProxy) already running in the cluster. To front it with a cloud load
balancer instead, don't fork `infisical-app`: build the Ingress from the k8s
lexicon's own cloud composites next to it and point `infisical-app`'s
`ingress` prop at `undefined` (ClusterIP-only) so both aren't creating
competing Ingress objects for the same Service:

| Cloud | Composite |
|---|---|
| AWS (EKS) | `AlbIngress` |
| GCP (GKE) | `GceIngress` / `GkeGateway` |
| Azure (AKS) | `AgicIngress` |

All three are exported from `@intentius/chant-lexicon-k8s` — see the
`chant-k8s` skill's composite decision tree for the full list (StorageClass,
ExternalDNS, Fluent Bit, and OpenTelemetry collector composites per cloud are
available the same way, for adopting a managed StorageClass or shipping logs
to a cloud-native sink).

## Known gaps

- No bastion / cluster-provisioning composite exists in this codebase — this
  starter assumes a cluster you can already `kubectl apply` against (same
  assumption upstream Infisical's own Helm chart makes).
- `src/examples/byo/infisical-db/db.ts` and
  `src/examples/byo/infisical-redis/redis.ts` hardcode their namespace
  string (flagged by the k8s lexicon's own `WK8001` lint check) rather than
  deriving it from `src/lib/params-env.ts` — deliberately, so the example
  reads as a self-contained snippet rather than requiring the full
  `namingParamsFromEnv()` env-var dance to follow along. A real deployment's
  own `params.ts` files never do this (see `src/infisical-db/params.ts`).
- `production`/`production-ha` don't differ from each other beyond replica
  counts in this starter — see `docs/tiers.md`'s note on extending that.
