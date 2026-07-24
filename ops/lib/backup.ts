/**
 * Postgres backup scripts — the on-demand/scheduled counterpart to
 * `infisical-backup.op.ts`. Same shape as `./seed.ts`: pure, unit-testable
 * script builders each `shell()` step runs, computing run-time values (a
 * fresh backup filename) in ordinary shell.
 *
 * A backup is additive and non-destructive, so `infisical-backup.op.ts` runs
 * on the local executor with no gate — unlike the restore path
 * (`./restore.ts`), which is destructive at cutover and gates.
 */

export interface DbPodRefs {
  /** Namespace the Postgres StatefulSet's pod lives in. */
  namespace: string;
  /** StatefulSet name (pod is `<name>-0`, single-replica). */
  statefulSetName: string;
  database: string;
  username: string;
}

/** Destination directory backups land in, on the invoking machine (CI runner, operator laptop). Configurable via `INFISICAL_BACKUP_DIR`, default `./backups`. */
export function backupSnapshotScript(refs: DbPodRefs): string {
  const pod = `${refs.statefulSetName}-0`;
  return [
    "set -euo pipefail",
    `DEST="\${INFISICAL_BACKUP_DIR:-./backups}"`,
    `mkdir -p "$DEST"`,
    `STAMP=$(date -u +%Y%m%dt%H%M%Sz)`,
    `FILE="$DEST/${refs.database}-$STAMP.sql.gz"`,
    `kubectl exec -n ${refs.namespace} ${pod} -- pg_dump -U ${refs.username} ${refs.database} | gzip > "$FILE"`,
    `echo "infisical-backup: wrote $FILE"`,
    `echo "{\\"file\\":\\"$FILE\\"}"`,
  ].join("\n");
}

/** Find the most recent backup file in `INFISICAL_BACKUP_DIR` (default `./backups`) for `refs.database`. Used by `./restore.ts`/`./restore-drill.ts`. */
export function latestBackupFileScript(database: string): string {
  return [
    "set -euo pipefail",
    `DEST="\${INFISICAL_BACKUP_DIR:-./backups}"`,
    `LATEST=$(ls -1t "$DEST"/${database}-*.sql.gz 2>/dev/null | head -n1 || true)`,
    `if [ -z "$LATEST" ]; then echo "no backup found for ${database} in $DEST" >&2; exit 1; fi`,
    `echo "$LATEST"`,
  ].join("\n");
}
