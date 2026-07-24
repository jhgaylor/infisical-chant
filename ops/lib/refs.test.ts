import { describe, expect, it } from "vitest";
import { opRefs } from "./refs";

const naming = { project: "infisical", env: "dev", instance: "a", tier: "light" as const, owner: "platform" };

describe("opRefs", () => {
  it("derives every ref via the shared naming helper, matching what the composites themselves name", () => {
    const refs = opRefs(naming);
    expect(refs.namespace).toBe("infisical-dev-a");
    expect(refs.dbStatefulSetName).toBe("infisical-dev-a-infisical-db-postgres");
    expect(refs.redisStatefulSetName).toBe("infisical-dev-a-infisical-redis-redis");
    expect(refs.appDeploymentName).toBe("infisical-dev-a-infisical-app-app");
    expect(refs.appSecretName).toBe("infisical-dev-a-infisical-app-app-secrets");
  });

  it("two different instances never collide", () => {
    const a = opRefs({ ...naming, instance: "a" });
    const b = opRefs({ ...naming, instance: "b" });
    expect(a.namespace).not.toBe(b.namespace);
    expect(a.appDeploymentName).not.toBe(b.appDeploymentName);
  });
});
