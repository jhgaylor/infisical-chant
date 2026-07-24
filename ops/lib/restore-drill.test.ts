import { describe, expect, it } from "vitest";
import { restoreDrillScript } from "./restore-drill";

const refs = { database: "infisical", username: "infisical", image: "postgres:16-alpine" };

describe("restoreDrillScript", () => {
  it("fails loudly when no backup exists", () => {
    expect(restoreDrillScript(refs)).toContain("no backup found for infisical");
  });

  it("creates and always cleans up a throwaway namespace, even on failure", () => {
    const script = restoreDrillScript(refs);
    expect(script).toContain("kubectl create namespace");
    expect(script).toContain("trap 'kubectl delete namespace");
  });

  it("asserts the restored database actually has tables, not just that the restore command exited 0", () => {
    const script = restoreDrillScript(refs);
    expect(script).toContain("information_schema.tables");
    expect(script).toContain("backup did not restore cleanly");
  });
});
