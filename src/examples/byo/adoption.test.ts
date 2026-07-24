import { describe, expect, it } from "vitest";
import { db } from "./infisical-db/db";
import { redis } from "./infisical-redis/redis";
import { app } from "./infisical-app/app";
import { props } from "../../composites/test-helpers";

describe("bring-your-own-everything adoption example", () => {
  it("infisical-db provisions nothing of its own", () => {
    expect(db.statefulSet).toBeUndefined();
    expect(db.service).toBeUndefined();
    expect(db.credentialsSecret).toBeUndefined();
    expect(db.connectionSecret).toBeUndefined();
  });

  it("infisical-redis provisions nothing of its own", () => {
    expect(redis.statefulSet).toBeUndefined();
    expect(redis.credentialsSecret).toBeUndefined();
  });

  it("infisical-app creates no app Secret in reference-existing mode", () => {
    expect(app.appSecret).toBeUndefined();
  });

  it("infisical-app's every secretKeyRef points at an externally-owned Secret name, never one this example invented", () => {
    const spec = props(app.deployment).spec as any;
    const env = spec.template.spec.containers[0].env as any[];
    const byName = Object.fromEntries(env.map((e) => [e.name, e.valueFrom?.secretKeyRef]));

    expect(byName.DB_CONNECTION_URI).toEqual({ name: "eso-managed-postgres", key: "connectionString" });
    expect(byName.REDIS_URL).toEqual({ name: "eso-managed-redis", key: "url" });
    expect(byName.ENCRYPTION_KEY).toEqual({ name: "eso-infisical-app-secrets", key: "encryption-key" });
    expect(byName.AUTH_SECRET).toEqual({ name: "eso-infisical-app-secrets", key: "auth-secret" });
  });

  it("infisical-app's Ingress carries the cert-manager annotation for the given ClusterIssuer", () => {
    const metadata = props(app.ingress!).metadata as any;
    expect(metadata.annotations["cert-manager.io/cluster-issuer"]).toBe("letsencrypt-prod");
  });
});
