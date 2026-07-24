import { describe, expect, it } from "vitest";
import { infisicalNamespace } from "./infisical-namespace";
import { props } from "./test-helpers";

const baseNaming = { project: "infisical", env: "dev", instance: "a", owner: "platform" };

describe("infisicalNamespace", () => {
  it("names the namespace via the shared naming helper", () => {
    const result = infisicalNamespace({ naming: { ...baseNaming, tier: "light" } });
    expect(props(result.namespace).metadata).toMatchObject({ name: "infisical-dev-a" });
  });

  it("creates a default-deny ingress NetworkPolicy", () => {
    const result = infisicalNamespace({ naming: { ...baseNaming, tier: "light" } });
    expect(result.networkPolicy).toBeDefined();
  });

  it("scales the ResourceQuota/LimitRange by tier", () => {
    const light = infisicalNamespace({ naming: { ...baseNaming, tier: "light" } });
    const ha = infisicalNamespace({ naming: { ...baseNaming, tier: "production-ha" } });
    expect((props(light.resourceQuota!).spec as any).hard["limits.cpu"]).toBe("4");
    expect((props(ha.resourceQuota!).spec as any).hard["limits.cpu"]).toBe("16");
  });
});
