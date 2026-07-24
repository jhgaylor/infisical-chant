import { describe, expect, it } from "vitest";
import { teardownScript } from "./teardown";

describe("teardownScript", () => {
  it("scopes the delete to chant's own ownership marker, this stack, and this env", () => {
    const script = teardownScript({ stack: "infisical", env: "prod" });
    expect(script).toContain("app.kubernetes.io/managed-by=chant");
    expect(script).toContain("chant.intentius.io/stack=infisical");
    expect(script).toContain("chant.intentius.io/env=prod");
  });

  it("deletes by label selector, never by a hardcoded namespace name", () => {
    const script = teardownScript({ stack: "infisical", env: "prod" });
    expect(script).toContain("kubectl delete namespace -l");
    expect(script).not.toMatch(/kubectl delete namespace infisical-prod/);
  });

  it("two different envs produce non-overlapping selectors", () => {
    const prod = teardownScript({ stack: "infisical", env: "prod" });
    const dev = teardownScript({ stack: "infisical", env: "dev" });
    expect(prod).not.toBe(dev);
  });
});
