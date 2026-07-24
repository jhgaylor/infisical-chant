# Bring-your-own-everything

A runnable adoption example: every referenceable seam across the three
stateful composites set to `reference-existing`, pointed at resources a
platform team already owns — a managed Postgres endpoint (RDS/Cloud SQL/Azure
Database for PostgreSQL), a managed Redis endpoint (Elasticache/Memorystore/
Azure Cache), and an operator-managed Secret for `ENCRYPTION_KEY`/
`AUTH_SECRET` (External Secrets Operator, Sealed Secrets, SOPS — anything that
lands a real `Secret` object in the namespace).

**Zero edits to any composite.** Every file here calls
`../../composites/*.ts` directly with `reference-existing` props. Nothing
under `src/composites/` changed to make this example work — that's the
point: adoption is parameter choice, not a fork. See `../../../docs/adoption.md`
for the full seam matrix and `../../../docs/naming.md` for why cross-stack
wiring here is a deterministic name, not a chant `stackOutput(...)` lookup.

## Layout

| Directory | Composite | Seam exercised |
|---|---|---|
| `infisical-db/` | `InfisicalDb` | `data: reference-existing` — external Postgres endpoint's connection Secret |
| `infisical-redis/` | `InfisicalRedis` | `data: reference-existing` — external Redis endpoint's connection Secret |
| `infisical-app/` | `InfisicalApp` | `secrets: reference-existing` — an operator-managed Secret holding `ENCRYPTION_KEY`/`AUTH_SECRET`, composed against the two `reference-existing` connection Secrets above |

## Running it

```sh
npx chant build src/examples/byo/infisical-db --lexicon k8s
npx chant build src/examples/byo/infisical-redis --lexicon k8s
npx chant build src/examples/byo/infisical-app --lexicon k8s
```

`infisical-db`/`infisical-redis` build to a Secret-only manifest (no
StatefulSet/Service — `reference-existing` provisions nothing of its own).
`infisical-app` builds the full Deployment/Service.

Correctness is also proven in `./adoption.test.ts`, asserting none of the
three ever construct a StatefulSet/Secret they don't own and that every
`secretKeyRef` in `infisical-app`'s container points at the given external
Secret names, not a name this example invented.

## What this deliberately doesn't cover

- No bastion / cluster-provisioning composite exists in this codebase — this
  starter assumes a cluster you can already `kubectl apply` against, same as
  upstream Infisical's own Helm chart.
- `infisical-app`'s Ingress is still a plain `networking.k8s.io/v1` Ingress in
  this example (no cloud-specific annotations). Swapping in a cloud-managed
  load balancer (`AlbIngress`/`GceIngress`/`AgicIngress`/`GkeGateway`) is a
  separate, orthogonal seam — see `../../../docs/adoption.md`.
