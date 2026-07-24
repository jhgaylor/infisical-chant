/**
 * Restore-drill script — proves the latest backup actually restores, without
 * touching the live deployment. Spins up a throwaway single-pod Postgres in
 * its own namespace, loads the backup, asserts it comes up healthy, deletes
 * the namespace. Non-destructive, so `infisical-restore-drill.op.ts` runs on
 * the local executor with no gate — unlike `./restore.ts`'s cutover.
 */

export interface RestoreDrillRefs {
  database: string;
  username: string;
  image: string;
}

export function restoreDrillScript(refs: RestoreDrillRefs): string {
  const drillNamespace = `infisical-restore-drill-$(date -u +%s)`;
  return [
    "set -euo pipefail",
    `DEST="\${INFISICAL_BACKUP_DIR:-./backups}"`,
    `LATEST=$(ls -1t "$DEST"/${refs.database}-*.sql.gz 2>/dev/null | head -n1 || true)`,
    `if [ -z "$LATEST" ]; then echo "restore-drill: no backup found for ${refs.database} in $DEST" >&2; exit 1; fi`,
    `NS="${drillNamespace}"`,
    `echo "restore-drill: restoring $LATEST into throwaway namespace $NS"`,
    `kubectl create namespace "$NS"`,
    `trap 'kubectl delete namespace "$NS" --ignore-not-found --wait=false' EXIT`,
    `kubectl run restore-drill-pg -n "$NS" --image=${refs.image} --restart=Never --env="POSTGRES_PASSWORD=drill" --env="POSTGRES_USER=${refs.username}" --env="POSTGRES_DB=${refs.database}" --port=5432`,
    `kubectl wait -n "$NS" --for=condition=Ready pod/restore-drill-pg --timeout=120s`,
    `gunzip -c "$LATEST" | kubectl exec -i -n "$NS" restore-drill-pg -- psql -U ${refs.username} -d ${refs.database}`,
    `COUNT=$(kubectl exec -n "$NS" restore-drill-pg -- psql -U ${refs.username} -d ${refs.database} -tAc "select count(*) from information_schema.tables where table_schema='public'")`,
    `if [ "$COUNT" -lt 1 ]; then echo "restore-drill: restored database has no tables — backup did not restore cleanly" >&2; exit 1; fi`,
    `echo "restore-drill: restored $COUNT table(s) from $LATEST — backup is valid"`,
  ].join("\n");
}
