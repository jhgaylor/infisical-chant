# Seeded defaults

A fresh Infisical deployment has no organization and no admin user — the
login screen is unusable until one exists. `npm run seed`
(`ops/infisical-seed.op.ts`) creates the first one, via **Infisical's own
`/api/v1/admin/bootstrap` endpoint** — never a direct database write, the
same guardrail loomster's `loom-seed` follows for Loom.

```sh
INFISICAL_SEED_ADMIN_PASSWORD=... \
INFISICAL_SEED_ADMIN_EMAIL=admin@example.com \
INFISICAL_SEED_ORG_NAME=acme \
  npm run seed
```

Idempotent: if the instance is already bootstrapped, the bootstrap endpoint
responds `400`/`409` and the seed script treats that as success rather than
an error (see `ops/lib/seed.ts`).

Defaults, if unset: `INFISICAL_SEED_ADMIN_EMAIL=admin@example.com`,
`INFISICAL_SEED_ORG_NAME` = your `INFISICAL_PROJECT` value.
`INFISICAL_API_BASE_URL` defaults to the in-cluster Service DNS name
(`http://<app-deployment-name>.<namespace>.svc.cluster.local`) — override it
to seed a deployment you're reaching through a port-forward or an Ingress
instead (e.g. `http://localhost:8080` for `just local-up`).
