import { describe, expect, it } from "vitest";
import { rotateAuthSecretScript } from "./rotate-auth-secret";

const refs = { namespace: "infisical-dev-a", appSecretName: "infisical-dev-a-infisical-app-app-secrets", appDeploymentName: "infisical-dev-a-infisical-app-app" };

describe("rotateAuthSecretScript", () => {
  it("only ever patches AUTH_SECRET, never ENCRYPTION_KEY", () => {
    const script = rotateAuthSecretScript(refs);
    expect(script).toContain("AUTH_SECRET");
    expect(script).not.toContain("ENCRYPTION_KEY");
  });

  it("generates a new secret when INFISICAL_NEW_AUTH_SECRET is unset", () => {
    expect(rotateAuthSecretScript(refs)).toContain("openssl rand -hex 32");
  });

  it("restarts and waits for the app rollout after patching the Secret", () => {
    const script = rotateAuthSecretScript(refs);
    expect(script.indexOf("kubectl patch secret")).toBeLessThan(script.indexOf("rollout restart"));
    expect(script.indexOf("rollout restart")).toBeLessThan(script.indexOf("rollout status"));
  });
});
