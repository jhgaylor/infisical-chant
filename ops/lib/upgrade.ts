/**
 * Upgrade script — migrate, then roll the app to a new image tag. The
 * migration Job re-runs first (a fresh Job object, the old one deleted since
 * `kubectl apply` can't update an already-completed Job's immutable spec —
 * see `../../src/components/infisical-migrate.component.ts`'s note on
 * re-running a Job), then the Deployment's image is patched and rolled out.
 * `infisical-upgrade.op.ts` gates this on `production`/`production-ha`
 * (an approval phase before it runs) and leaves it ungated on `light` — the
 * same tier-based gating loomster's `loom-upgrade-*` Ops use.
 */

export interface UpgradeRefs {
  namespace: string;
  migrateManifest: string;
  appDeploymentName: string;
  appContainerName: string;
}

export function upgradeScript(refs: UpgradeRefs, imageTag: string): string {
  return [
    "set -euo pipefail",
    ...(imageTag ? [] : ['echo "infisical-upgrade: INFISICAL_UPGRADE_IMAGE is required (e.g. infisical/infisical:1.2.3-postgres)" >&2; exit 1']),
    `echo "infisical-upgrade: re-running migrations for image tag ${imageTag}"`,
    `kubectl delete job -l app.kubernetes.io/component=infisical-migrate -n ${refs.namespace} --ignore-not-found`,
    `kubectl apply -f "${refs.migrateManifest}"`,
    `kubectl wait --for=condition=complete job -l app.kubernetes.io/component=infisical-migrate -n ${refs.namespace} --timeout=300s`,
    `echo "infisical-upgrade: rolling infisical-app to ${imageTag}"`,
    `kubectl set image deployment/${refs.appDeploymentName} ${refs.appContainerName}=${imageTag} -n ${refs.namespace}`,
    `kubectl rollout status deployment/${refs.appDeploymentName} -n ${refs.namespace} --timeout=300s`,
  ].join("\n");
}

/** Compensation on a failed rollout — `kubectl rollout undo` reverts to the previous ReplicaSet's image. Does not undo the migration (forward-only, same convention loomster's own upgrade Ops document). */
export function upgradeRollbackScript(refs: UpgradeRefs): string {
  return [
    "set -euo pipefail",
    `echo "infisical-upgrade: rolling back infisical-app to its previous image"`,
    `kubectl rollout undo deployment/${refs.appDeploymentName} -n ${refs.namespace}`,
    `kubectl rollout status deployment/${refs.appDeploymentName} -n ${refs.namespace} --timeout=300s`,
  ].join("\n");
}
