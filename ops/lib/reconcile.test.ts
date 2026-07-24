import { describe, expect, it } from "vitest";
import { reconcileScript } from "./reconcile";

describe("reconcileScript", () => {
  it("exits clean with no PR when there is no drift", () => {
    const script = reconcileScript("dist/infisical-app.yaml");
    expect(script).toContain('if [ -z "$DIFF" ]; then echo "infisical-reconcile: no drift');
    expect(script).toContain("exit 0");
  });

  it("never runs kubectl apply — read-only against the cluster", () => {
    expect(reconcileScript("dist/infisical-app.yaml")).not.toContain("kubectl apply");
  });

  it("opens a PR carrying the diff, never commits to main directly", () => {
    const script = reconcileScript("dist/infisical-app.yaml");
    expect(script).toContain("git checkout -b");
    expect(script).toContain("gh pr create");
    expect(script).not.toMatch(/git checkout main\b/);
  });
});
