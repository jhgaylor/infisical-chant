import { describe, expect, it } from "vitest";
import { InfisicalRedis, infisicalRedisConnectionSecretRef } from "./infisical-redis";
import { props } from "./test-helpers";

const naming = { project: "infisical", env: "dev", instance: "a", tier: "light" as const, owner: "platform" };
const namespace = "infisical-dev-a";

describe("InfisicalRedis", () => {
  it("provision mode creates a StatefulSet, headless Service, and two Secrets", () => {
    const redis = InfisicalRedis({ naming, namespace, data: { password: "s3cr3t" } });
    expect(redis.statefulSet).toBeDefined();
    expect(redis.service).toBeDefined();
    expect(redis.credentialsSecret).toBeDefined();
    expect(redis.connectionSecret).toBeDefined();
  });

  it("sources REDIS_PASSWORD via secretKeyRef, never a literal env value", () => {
    const redis = InfisicalRedis({ naming, namespace, data: { password: "s3cr3t" } });
    const spec = props(redis.statefulSet!).spec as any;
    const container = spec.template.spec.containers[0];
    const passwordEnv = container.env.find((e: any) => e.name === "REDIS_PASSWORD");
    expect(passwordEnv.value).toBeUndefined();
    expect(passwordEnv.valueFrom.secretKeyRef.name).toBe((props(redis.credentialsSecret!).metadata as any).name);
  });

  it("composes a REDIS_URL into the connection Secret's stringData", () => {
    const redis = InfisicalRedis({ naming, namespace, data: { password: "s3cr3t" } });
    const stringData = props(redis.connectionSecret!).stringData as Record<string, string>;
    expect(stringData.REDIS_URL).toBe(`redis://:s3cr3t@infisical-dev-a-infisical-redis-redis.infisical-dev-a.svc.cluster.local:6379/0`);
  });

  it("reference-existing mode provisions nothing and threads the given Secret reference through unchanged", () => {
    const redis = InfisicalRedis({
      naming,
      namespace,
      data: { mode: "reference-existing", existingSecretName: "managed-redis" },
    });
    expect(redis.statefulSet).toBeUndefined();
    expect(infisicalRedisConnectionSecretRef(naming, { mode: "reference-existing", existingSecretName: "managed-redis" })).toEqual({
      name: "managed-redis",
      key: "REDIS_URL",
    });
  });
});
