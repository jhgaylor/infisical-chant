import { describe, expect, it } from "vitest";
import { upgradeScript, upgradeRollbackScript } from "./upgrade";

const refs = {
  namespace: "infisical-dev-a",
  migrateManifest: "dist/infisical-migrate.yaml",
  appDeploymentName: "infisical-dev-a-infisical-app-app",
  appContainerName: "infisical",
};

describe("upgradeScript", () => {
  it("refuses to run with no image tag given at all", () => {
    const script = upgradeScript(refs, "");
    expect(script).toContain("INFISICAL_UPGRADE_IMAGE is required");
  });

  it("migrates before rolling the app image", () => {
    const script = upgradeScript(refs, "infisical/infisical:1.2.3-postgres");
    expect(script.indexOf("kubectl apply -f")).toBeLessThan(script.indexOf("kubectl set image"));
  });

  it("deletes the previous migrate Job before re-applying (Job specs are immutable once run)", () => {
    const script = upgradeScript(refs, "infisical/infisical:1.2.3-postgres");
    expect(script).toContain("kubectl delete job -l app.kubernetes.io/component=infisical-migrate");
  });

  it("waits for the migration to complete before touching the app Deployment", () => {
    const script = upgradeScript(refs, "infisical/infisical:1.2.3-postgres");
    expect(script.indexOf("condition=complete")).toBeLessThan(script.indexOf("kubectl set image"));
  });

  it("sets the exact given image tag on the app container", () => {
    const script = upgradeScript(refs, "infisical/infisical:1.2.3-postgres");
    expect(script).toContain(`kubectl set image deployment/${refs.appDeploymentName} ${refs.appContainerName}=infisical/infisical:1.2.3-postgres`);
  });
});

describe("upgradeRollbackScript", () => {
  it("rolls back via kubectl rollout undo, not a re-apply", () => {
    expect(upgradeRollbackScript(refs)).toContain(`kubectl rollout undo deployment/${refs.appDeploymentName}`);
  });
});
