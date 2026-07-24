# Tiers & targets

Three tiers, set by `INFISICAL_TIER` (`src/lib/params-env.ts`), mirroring the
three-tier dial [loomster](https://github.com/INTENTIUS/loomster) uses for
Loom-on-AWS:

| | `light` | `production` | `production-ha` |
|---|---|---|---|
| `infisical-app` replicas | 1 | 2 | 3 |
| HPA / PodDisruptionBudget | none | yes (min 2, max 4) | yes (min 3, max 6) |
| `infisical-db` storage | 10Gi | 20Gi | 20Gi |
| `infisical-namespace` CPU/memory quota | 4 / 8Gi | 8 / 16Gi | 16 / 32Gi |
| `infisical-upgrade-*` gating | ungated (`-light`) | gated (`-production`) | gated (`-production`) |
| Recommended `infisical-db`/`infisical-redis` mode | `provision` (in-cluster) | `reference-existing` (managed) | `reference-existing` (managed) |

## What `light` is for

The cheapest, fully self-contained deployment: Postgres and Redis both run
as single-replica StatefulSets in-cluster, no HPA, no PDB. Good for a
throwaway environment, a demo, or `just local-up`'s k3d cluster. Not
highly available — a node reschedule means a brief outage while the
StatefulSet pod restarts and reattaches its PVC.

## What `production`/`production-ha` add

Autoscaling and a PodDisruptionBudget on `infisical-app`, larger resource
quotas, and gated upgrade/rotate/teardown Ops. **Neither tier makes
`infisical-db`/`infisical-redis`'s in-cluster `provision` mode highly
available** — a single StatefulSet replica is a single point of failure
regardless of tier. Real HA for the data tier means one of:

- A managed database/cache (RDS, Cloud SQL, Azure Database for PostgreSQL;
  Elasticache, Memorystore, Azure Cache) — set
  `INFISICAL_DB_MODE=reference-existing` /
  `INFISICAL_REDIS_MODE=reference-existing` and point at a Secret holding
  its connection string (see `docs/adoption.md`). **This is the recommended
  production path** — it's also what most managed-Kubernetes users already
  reach for.
- A dedicated in-cluster operator (CloudNativePG, Zalando's
  postgres-operator, a Redis Operator/Sentinel setup) — out of scope for
  this starter. Swapping one in means writing a new composite alongside
  `src/composites/infisical-db.ts` and pointing `src/infisical-db/db.ts` at
  it instead; no fork of anything else in this repo required.

`production`/`production-ha` are otherwise identical in this starter (same
replica ceiling difference above). If your deployment needs a real
distinction between them (e.g. multi-AZ node pool anti-affinity), add it as
a further tier-conditioned branch in `src/composites/infisical-app.ts`,
following the same pattern `tierReplicas`/`buildAutoscaling` already use.

## Targets

- **Local** — `just local-up` / `just local-down`, a real k3d cluster in
  Docker. See `docs/local.md`.
- **Any real cluster** — anything `kubectl` can reach: a managed cluster
  (EKS/GKE/AKS/DOKS/OKE/...), on-prem, OpenShift, k3s on bare metal. Nothing
  in `src/` is cloud-specific; see `docs/adoption.md` for the seams that let
  you plug in cloud-managed pieces (ingress, storage class) without forking
  a composite.
