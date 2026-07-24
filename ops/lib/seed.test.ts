import { describe, expect, it } from "vitest";
import { bootstrapScript } from "./seed";

const refs = { baseUrl: "http://infisical-app.infisical-dev-a.svc.cluster.local", adminEmail: "admin@example.com", organizationName: "acme" };

describe("bootstrapScript", () => {
  it("fails fast with no INFISICAL_SEED_ADMIN_PASSWORD", () => {
    const script = bootstrapScript(refs);
    expect(script).toContain("INFISICAL_SEED_ADMIN_PASSWORD is required");
  });

  it("bakes the base URL, admin email, and org name into the request", () => {
    const script = bootstrapScript(refs);
    expect(script).toContain(refs.baseUrl);
    expect(script).toContain(refs.adminEmail);
    expect(script).toContain(refs.organizationName);
  });

  it("treats an already-bootstrapped instance (400/409) as success", () => {
    const script = bootstrapScript(refs);
    expect(script).toContain('"400"');
    expect(script).toContain('"409"');
    expect(script).toContain("already bootstrapped");
  });

  it("uses set -euo pipefail for fail-fast semantics", () => {
    expect(bootstrapScript(refs)).toContain("set -euo pipefail");
  });
});
