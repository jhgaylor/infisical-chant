import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { namingParamsFromEnv } from "./params-env";

const ENV_KEYS = ["INFISICAL_PROJECT", "INFISICAL_ENV", "INFISICAL_INSTANCE", "INFISICAL_TIER", "INFISICAL_OWNER"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("namingParamsFromEnv", () => {
  it("defaults to project=infisical, env=dev, instance=a, tier=light, owner=platform", () => {
    expect(namingParamsFromEnv()).toEqual({ project: "infisical", env: "dev", instance: "a", tier: "light", owner: "platform" });
  });

  it("reads every field from its INFISICAL_* env var", () => {
    process.env.INFISICAL_PROJECT = "acme-infisical";
    process.env.INFISICAL_ENV = "prod";
    process.env.INFISICAL_INSTANCE = "b";
    process.env.INFISICAL_TIER = "production-ha";
    process.env.INFISICAL_OWNER = "security-team";

    expect(namingParamsFromEnv()).toEqual({
      project: "acme-infisical",
      env: "prod",
      instance: "b",
      tier: "production-ha",
      owner: "security-team",
    });
  });

  it("rejects an invalid INFISICAL_TIER", () => {
    process.env.INFISICAL_TIER = "staging";
    expect(() => namingParamsFromEnv()).toThrow(/INFISICAL_TIER must be one of/);
  });
});
