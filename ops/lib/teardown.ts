/**
 * Teardown script — gated (see `infisical-teardown.op.ts`), owned-only,
 * marker-scoped. Every Infisical deployment lives in exactly one Namespace
 * (`infisical-namespace`'s stack), and every resource in it — including the
 * Namespace itself — carries chant's ownership marker
 * (`app.kubernetes.io/managed-by=chant` + `chant.intentius.io/stack=<stack>`
 * + `chant.intentius.io/env=<env>`, stamped by the k8s serializer from
 * `chant.config.ts`'s `ownership` field). Deleting the Namespace by that
 * label selector — never by name — cascades every resource inside it in one
 * safe, correctly-scoped command: no foreign namespace (a different stack,
 * or the same stack in a different env) ever matches, and no cluster-wide
 * resource is touched.
 */

export interface TeardownRefs {
  stack: string;
  env: string;
}

export function teardownScript(refs: TeardownRefs): string {
  const selector = `app.kubernetes.io/managed-by=chant,chant.intentius.io/stack=${refs.stack},chant.intentius.io/env=${refs.env}`;
  return [
    "set -euo pipefail",
    `echo "infisical-teardown: deleting every namespace matching '${selector}'"`,
    `kubectl delete namespace -l "${selector}" --ignore-not-found --wait=true`,
    `echo "infisical-teardown: done"`,
  ].join("\n");
}
