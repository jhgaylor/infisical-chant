import { describe, expect, it } from "vitest";
import { InfisicalDb, infisicalDbConnectionSecretRef } from "./infisical-db";
import { props } from "./test-helpers";

const naming = { project: "infisical", env: "dev", instance: "a", tier: "light" as const, owner: "platform" };
const namespace = "infisical-dev-a";

describe("InfisicalDb", () => {
  it("provision mode creates a StatefulSet, headless Service, and two Secrets", () => {
    const db = InfisicalDb({ naming, namespace, data: { password: "s3cr3t" } });
    expect(db.statefulSet).toBeDefined();
    expect(db.service).toBeDefined();
    expect(db.credentialsSecret).toBeDefined();
    expect(db.connectionSecret).toBeDefined();
  });

  it("names every resource via the shared naming helper, not a literal", () => {
    const db = InfisicalDb({ naming, namespace, data: { password: "s3cr3t" } });
    const meta = props(db.statefulSet).metadata as Record<string, unknown>;
    expect(meta.name).toBe("infisical-dev-a-infisical-db-postgres");
    expect(meta.namespace).toBe(namespace);
  });

  it("sources POSTGRES_PASSWORD via secretKeyRef, never a literal env value", () => {
    const db = InfisicalDb({ naming, namespace, data: { password: "s3cr3t" } });
    const spec = props(db.statefulSet).spec as any;
    const container = spec.template.spec.containers[0];
    const passwordEnv = container.env.find((e: any) => e.name === "POSTGRES_PASSWORD");
    expect(passwordEnv.value).toBeUndefined();
    expect(passwordEnv.valueFrom.secretKeyRef.name).toBe((props(db.credentialsSecret!).metadata as any).name);
  });

  it("composes a DB_CONNECTION_URI into the connection Secret's stringData, never a container env literal", () => {
    const db = InfisicalDb({ naming, namespace, data: { password: "s3cr3t", database: "app", username: "app_user" } });
    const stringData = props(db.connectionSecret!).stringData as Record<string, string>;
    expect(stringData.DB_CONNECTION_URI).toContain("postgresql://app_user:s3cr3t@");
    expect(stringData.DB_CONNECTION_URI).toContain("/app");
  });

  it("infisicalDbConnectionSecretRef resolves to the composed connection Secret's name", () => {
    const db = InfisicalDb({ naming, namespace, data: { password: "s3cr3t" } });
    const ref = infisicalDbConnectionSecretRef(naming, { mode: "provision" });
    expect(ref).toEqual({ name: (props(db.connectionSecret!).metadata as any).name, key: "DB_CONNECTION_URI" });
  });

  it("sizes storage by tier when unset", () => {
    const light = InfisicalDb({ naming, namespace, data: { password: "x" } });
    const ha = InfisicalDb({ naming: { ...naming, tier: "production-ha" }, namespace, data: { password: "x" } });
    const lightStorage = (props(light.statefulSet).spec as any).volumeClaimTemplates[0].spec.resources.requests.storage;
    const haStorage = (props(ha.statefulSet).spec as any).volumeClaimTemplates[0].spec.resources.requests.storage;
    expect(lightStorage).toBe("10Gi");
    expect(haStorage).toBe("20Gi");
  });

  it("reference-existing mode provisions nothing and threads the given Secret reference through unchanged", () => {
    const db = InfisicalDb({
      naming,
      namespace,
      data: { mode: "reference-existing", existingSecretName: "managed-postgres", existingSecretKey: "uri" },
    });
    expect(db.statefulSet).toBeUndefined();
    expect(db.service).toBeUndefined();
    expect(db.credentialsSecret).toBeUndefined();
    expect(db.connectionSecret).toBeUndefined();
    expect(infisicalDbConnectionSecretRef(naming, { mode: "reference-existing", existingSecretName: "managed-postgres", existingSecretKey: "uri" })).toEqual({
      name: "managed-postgres",
      key: "uri",
    });
  });

  it("reference-existing mode defaults the key to DB_CONNECTION_URI", () => {
    InfisicalDb({ naming, namespace, data: { mode: "reference-existing", existingSecretName: "managed-postgres" } });
    expect(infisicalDbConnectionSecretRef(naming, { mode: "reference-existing", existingSecretName: "managed-postgres" })).toEqual({
      name: "managed-postgres",
      key: "DB_CONNECTION_URI",
    });
  });

  it("two instances of the same tier never collide on resource names", () => {
    const a = InfisicalDb({ naming: { ...naming, instance: "a" }, namespace, data: { password: "x" } });
    const b = InfisicalDb({ naming: { ...naming, instance: "b" }, namespace, data: { password: "x" } });
    expect((props(a.statefulSet!).metadata as any).name).not.toBe((props(b.statefulSet!).metadata as any).name);
  });
});
