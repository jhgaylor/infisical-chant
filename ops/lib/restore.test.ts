import { describe, expect, it } from "vitest";
import { restoreScript } from "./restore";

const refs = {
  namespace: "infisical-dev-a",
  statefulSetName: "infisical-dev-a-infisical-db-postgres",
  appDeploymentName: "infisical-dev-a-infisical-app-app",
  database: "infisical",
  username: "infisical",
};

describe("restoreScript", () => {
  it("refuses to run against a missing backup file", () => {
    const script = restoreScript(refs, "./backups/infisical-x.sql.gz");
    expect(script).toContain('if [ ! -f "./backups/infisical-x.sql.gz" ]');
  });

  it("refuses to run with no backup file given at all", () => {
    const script = restoreScript(refs, "");
    expect(script).toContain("INFISICAL_RESTORE_FILE is required");
  });

  it("scales the app to zero before touching the database, and back up after", () => {
    const script = restoreScript(refs, "./backups/infisical-x.sql.gz");
    const scaleDownIndex = script.indexOf("--replicas=0");
    const dropIndex = script.indexOf("DROP DATABASE");
    const scaleUpIndex = script.indexOf("--replicas=1");
    expect(scaleDownIndex).toBeGreaterThan(-1);
    expect(scaleDownIndex).toBeLessThan(dropIndex);
    expect(scaleUpIndex).toBeGreaterThan(dropIndex);
  });

  it("waits for the app rollout to complete after restoring", () => {
    const script = restoreScript(refs, "./backups/infisical-x.sql.gz");
    expect(script.lastIndexOf("rollout status")).toBeGreaterThan(script.indexOf("--replicas=1"));
  });
});
