import { describe, expect, it } from "vitest";
import { backupSnapshotScript, latestBackupFileScript } from "./backup";

const refs = { namespace: "infisical-dev-a", statefulSetName: "infisical-dev-a-infisical-db-postgres", database: "infisical", username: "infisical" };

describe("backupSnapshotScript", () => {
  it("execs pg_dump against the StatefulSet's single pod (ordinal 0)", () => {
    const script = backupSnapshotScript(refs);
    expect(script).toContain(`kubectl exec -n ${refs.namespace} ${refs.statefulSetName}-0 -- pg_dump -U ${refs.username} ${refs.database}`);
  });

  it("writes a timestamped, gzipped file to INFISICAL_BACKUP_DIR (default ./backups)", () => {
    const script = backupSnapshotScript(refs);
    expect(script).toContain('DEST="${INFISICAL_BACKUP_DIR:-./backups}"');
    expect(script).toContain("gzip >");
  });
});

describe("latestBackupFileScript", () => {
  it("globs for the database's most recent backup and fails loudly if none exist", () => {
    const script = latestBackupFileScript("infisical");
    expect(script).toContain("infisical-*.sql.gz");
    expect(script).toContain("no backup found for infisical");
  });
});
