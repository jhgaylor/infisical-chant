/**
 * Restore + cutover script — gated (see `infisical-restore.op.ts`): scales
 * `infisical-app` to zero, drops and reloads the live database from a named
 * backup file, then scales the app back up. Destructive (overwrites
 * whatever is currently in the database), unlike the non-destructive
 * `./restore-drill.ts`.
 */

export interface RestoreRefs {
  namespace: string;
  statefulSetName: string;
  appDeploymentName: string;
  database: string;
  username: string;
}

export function restoreScript(refs: RestoreRefs, backupFile: string): string {
  const pod = `${refs.statefulSetName}-0`;
  return [
    "set -euo pipefail",
    `if [ -z "${backupFile}" ]; then echo "restore: INFISICAL_RESTORE_FILE is required (path to a backup produced by infisical-backup)" >&2; exit 1; fi`,
    `if [ ! -f "${backupFile}" ]; then echo "restore: backup file not found: ${backupFile}" >&2; exit 1; fi`,
    `echo "restore: scaling infisical-app to 0 replicas"`,
    `kubectl scale deployment ${refs.appDeploymentName} -n ${refs.namespace} --replicas=0`,
    `kubectl rollout status deployment ${refs.appDeploymentName} -n ${refs.namespace} --timeout=120s || true`,
    `echo "restore: dropping and recreating ${refs.database}"`,
    `kubectl exec -n ${refs.namespace} ${pod} -- psql -U ${refs.username} -d postgres -c "DROP DATABASE IF EXISTS ${refs.database}"`,
    `kubectl exec -n ${refs.namespace} ${pod} -- psql -U ${refs.username} -d postgres -c "CREATE DATABASE ${refs.database}"`,
    `gunzip -c "${backupFile}" | kubectl exec -i -n ${refs.namespace} ${pod} -- psql -U ${refs.username} -d ${refs.database}`,
    `echo "restore: restored ${backupFile} — scaling infisical-app back up"`,
    `kubectl scale deployment ${refs.appDeploymentName} -n ${refs.namespace} --replicas=1`,
    `kubectl rollout status deployment ${refs.appDeploymentName} -n ${refs.namespace} --timeout=300s`,
  ].join("\n");
}
