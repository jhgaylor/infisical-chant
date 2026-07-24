import { describe, expect, it } from "vitest";
import { infisicalNaming, namespaceFor } from "./naming";

const baseParams = {
  project: "infisical",
  env: "prod",
  instance: "a",
  tier: "production" as const,
  owner: "platform",
};

describe("infisicalNaming", () => {
  it("derives the fixed segment order for a default-shape name", () => {
    const naming = infisicalNaming(baseParams, "infisical-db");
    expect(naming.name("primary")).toBe("infisical-prod-a-infisical-db-primary");
  });

  it("derives the namespace from project/env/instance only", () => {
    const naming = infisicalNaming(baseParams, "infisical-db");
    expect(naming.namespace()).toBe("infisical-prod-a");
  });

  it("namespaceFor() matches naming.namespace() with no component needed", () => {
    expect(namespaceFor(baseParams)).toBe("infisical-prod-a");
    expect(namespaceFor(baseParams)).toBe(infisicalNaming(baseParams, "infisical-app").namespace());
  });

  it("sanitizes non-DNS characters and collapses hyphens", () => {
    const naming = infisicalNaming({ ...baseParams, project: "My_Infisical!!" }, "infisical-app");
    expect(naming.name("svc")).toMatch(/^[a-z0-9-]+$/);
    expect(naming.name("svc")).not.toContain("_");
    expect(naming.name("svc")).not.toContain("--");
  });

  it("truncates a default-shape name only past 253 chars", () => {
    const naming = infisicalNaming(baseParams, "infisical-app");
    const short = naming.name("x");
    expect(short.length).toBeLessThan(253);

    const longResource = "x".repeat(300);
    const long = naming.name(longResource);
    expect(long.length).toBeLessThanOrEqual(253);
  });

  it("enforces the 63-char DNS label ceiling and alpha start for dnsLabel-shaped names", () => {
    const naming = infisicalNaming(baseParams, "infisical-app");
    const label = naming.name("service", { service: "dnsLabel" });
    expect(label.length).toBeLessThanOrEqual(63);
    expect(label).toMatch(/^[a-z]/);
  });

  it("prefixes a dnsLabel name that would otherwise start with a digit", () => {
    const naming = infisicalNaming({ ...baseParams, project: "9nine" }, "app");
    const label = naming.name("svc", { service: "dnsLabel" });
    expect(label).toMatch(/^[a-z]/);
  });

  it("two different long inputs sharing a long common prefix truncate to distinct names", () => {
    const naming = infisicalNaming(baseParams, "infisical-app");
    const a = naming.name(`${"shared-prefix-".repeat(20)}a`, { service: "dnsLabel" });
    const b = naming.name(`${"shared-prefix-".repeat(20)}b`, { service: "dnsLabel" });
    expect(a).not.toBe(b);
  });

  it("carries tier/env/owner/instance through to labels()", () => {
    const naming = infisicalNaming(baseParams, "infisical-db");
    expect(naming.labels()).toEqual({
      "app.kubernetes.io/part-of": "infisical",
      "app.kubernetes.io/managed-by": "chant",
      "infisical-chant.io/component": "infisical-db",
      "infisical-chant.io/tier": "production",
      "infisical-chant.io/env": "prod",
      "infisical-chant.io/owner": "platform",
      "infisical-chant.io/instance": "a",
    });
  });

  it("merges extra labels without dropping the standard set", () => {
    const naming = infisicalNaming(baseParams, "infisical-db");
    const labels = naming.labels({ "app.kubernetes.io/name": "postgres" });
    expect(labels["app.kubernetes.io/name"]).toBe("postgres");
    expect(labels["infisical-chant.io/component"]).toBe("infisical-db");
  });

  it("two different instances of the same component never collide", () => {
    const a = infisicalNaming({ ...baseParams, instance: "a" }, "infisical-db").name("primary");
    const b = infisicalNaming({ ...baseParams, instance: "b" }, "infisical-db").name("primary");
    expect(a).not.toBe(b);
  });
});
