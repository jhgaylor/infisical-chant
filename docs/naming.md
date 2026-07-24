# Naming, labeling, and cross-stack wiring

## The naming convention

Every physical Kubernetes resource name in this project comes from one
helper: `src/lib/naming.ts`'s `infisicalNaming(params, component)`. It
derives a fixed-order name — `{project}-{env}-{instance}-{component}-{resource}`
— and a standard label set from one parameter source
(`InfisicalNamingParams`: `project`, `env`, `instance`, `tier`, `owner`).

```ts
const naming = infisicalNaming(
  { project: "infisical", env: "prod", instance: "a", tier: "production", owner: "platform" },
  "infisical-db",
);

naming.name("primary");     // "infisical-prod-a-infisical-db-primary"
naming.namespace();         // "infisical-prod-a" (project+env+instance only)
naming.labels();            // standard label set, see below
```

The `instance` segment is what lets N Infisical deployments share one
cluster without colliding — the same role loomster's `instance` segment
plays for N Loom deployments in one AWS account.

Two name shapes are supported (`NameOptions.service`):

- `"default"` — a DNS-1123 subdomain, ≤253 chars. Correct for most resources
  (Deployment, StatefulSet, Secret, ConfigMap, Job, Ingress, ...).
- `"dnsLabel"` — the tighter DNS-1035 label (≤63 chars, must start with a
  lowercase letter) that Service and Namespace names require.

Names that would overflow the limit are truncated with a short content hash
appended, so two long names that share a common prefix never collide (see
`truncateWithHash` in `src/lib/naming.ts`).

## Labels

`naming.labels(extra?)` returns:

```json
{
  "app.kubernetes.io/part-of": "infisical",
  "app.kubernetes.io/managed-by": "chant",
  "infisical-chant.io/component": "infisical-db",
  "infisical-chant.io/tier": "production",
  "infisical-chant.io/env": "prod",
  "infisical-chant.io/owner": "platform",
  "infisical-chant.io/instance": "a"
}
```

`chant.config.ts`'s `ownership` field additionally stamps chant's own
ownership marker on every resource the k8s lexicon's serializer supports:
`app.kubernetes.io/managed-by=chant` (shared with the label above — same
value, same key, one source of truth) plus `chant.intentius.io/stack` and
`chant.intentius.io/env`. `infisical-teardown`'s namespace delete and
`infisical-reconcile`'s owned-only scope both key off this marker — see
`ops/lib/teardown.ts`.

## Why this project has no `stackOutput(...)`

If you've read [loomster](https://github.com/INTENTIUS/loomster) (the chant
project this starter's structure is modeled on), you'll notice every
cross-component reference there goes through chant's `stackOutput(stack,
key)` — because each loomster component is its own CloudFormation stack, and
CloudFormation Outputs are the only way one stack reads a value from
another.

Kubernetes doesn't have that boundary. Every component in this project
deploys into the **same namespace**, and same-namespace resources address
each other by name directly — a `Secret` a Pod mounts via `secretKeyRef`
just needs to know that Secret's name. Since every name here is
**deterministic** (derived from `infisicalNaming(...)`, never randomly
generated at synth time), any stack can independently compute the exact name
another stack will produce, with no live lookup at all:

```ts
// src/infisical-migrate/params.ts
import { infisicalDbConnectionSecretRef } from "../composites/infisical-db";
import * as dbParams from "../infisical-db/params";

export const dbConnectionSecretRef = infisicalDbConnectionSecretRef(namingParams, dbParams.connectionSeam());
```

`infisicalDbConnectionSecretRef` (in `src/composites/infisical-db.ts`) is the
single source of truth both `InfisicalDb` itself and every consumer call —
so the name a consumer computes and the name `infisical-db` actually
provisions can never drift apart. `connectionSeam()` (in
`src/infisical-db/params.ts`) exposes just the `mode`/`existingSecretName`
inputs needed to resolve that ref — never the DB password, which
`infisical-migrate`/`infisical-app` have no reason to touch.

This is the Kubernetes-native replacement for `stackOutput(...)`, not a
missing feature.

## Lint enforcement — INF001

`.chant/rules/no-hardcoded-name.ts` (INF001) flags any string literal on
`metadata.name` inside `src/composites/**`, `src/components/**`, or a
`*.component.ts` file — every physical name must come from
`infisicalNaming(...).name(...)`. It's scoped narrowly to `metadata.name`
specifically (not every `name:` property in a file) so it doesn't flag a
container name, a volume name, or an env var name — see that file's own
docstring.
