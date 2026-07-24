# Run Infisical on your laptop

```sh
export INFISICAL_DB_PASSWORD=devpassword
export INFISICAL_REDIS_PASSWORD=devpassword
export ENCRYPTION_KEY=$(openssl rand -hex 32)
export AUTH_SECRET=$(openssl rand -hex 32)
export INFISICAL_SITE_URL=http://localhost:8080

just local-up
```

`just local-up` (`ops/infisical-local-up.op.ts`) drives:

1. **`k3dUp`** — creates a real, vanilla-Kubernetes-in-Docker cluster
   (k3d), mapping its Traefik load balancer to `localhost:8080`. Idempotent:
   re-running reuses an existing cluster of the same name.
2. **`build`** — runs `npm run synth`, producing `dist/*.yaml` from current
   `src/`.
3. **`kubectlApply`** — applies every manifest, dependency-ordered
   (namespace → db/redis → migrate → app).
4. **Wait** — `kubectl rollout status`/`kubectl wait` for each workload to
   report healthy.

Once it reports ready:

```sh
kubectl port-forward -n infisical-dev-a svc/infisical-dev-a-infisical-app-app 8080:80
```

and open `http://localhost:8080`. Then, to create the first admin org:

```sh
INFISICAL_SEED_ADMIN_PASSWORD=... npm run seed
```

Tear it down with `just local-down` (`ops/infisical-local-down.op.ts` —
`k3dDown`, idempotent).

## What's real, what's a dev shortcut

- The images, manifests, and rollout are exactly what a real cluster apply
  uses — no emulation layer (unlike loomster's Floci, which emulates AWS
  services rather than running a real API against them). A k3d cluster
  *is* a real, if small, Kubernetes cluster.
- `INFISICAL_DB_MODE`/`INFISICAL_REDIS_MODE` default to `provision`
  (in-cluster Postgres/Redis) for local — that's the right default for a
  laptop, and the wrong one for real production (see `docs/adoption.md`).
- This requires Docker + k3d on the machine running it. Neither this
  repo's own CI nor an agent sandbox with no Docker socket can run
  `just local-up` — it's an on-demand, human-operated command, the same
  scope loomster's own `production-floci-e2e`/`production-live-e2e` targets
  carve out as "not part of `just check`".

## Caveats

- `infisical-migrate`'s Job has a fixed name — re-running `just local-up`
  against an already-migrated database needs the old Job deleted first
  (`kubectl delete job -l app.kubernetes.io/component=infisical-migrate -n
  <namespace>`); see `src/components/infisical-migrate.component.ts`'s note.
- k3d's default Traefik ingress controller doesn't route by itself unless
  `infisical-app`'s Ingress `host` matches what you connect with — this
  guide's `kubectl port-forward` step sidesteps that entirely for a quick
  local check. Set `INFISICAL_APP_INGRESS_HOST=infisical.localhost` (and add
  it to `/etc/hosts`) to exercise the Ingress path for real.
