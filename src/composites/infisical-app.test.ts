import { describe, expect, it } from "vitest";
import { InfisicalApp } from "./infisical-app";
import { props } from "./test-helpers";

const naming = { project: "infisical", env: "dev", instance: "a", tier: "light" as const, owner: "platform" };
const namespace = "infisical-dev-a";
const dbConnectionSecretRef = { name: "infisical-dev-a-infisical-db-pg-connection", key: "DB_CONNECTION_URI" };
const redisConnectionSecretRef = { name: "infisical-dev-a-infisical-redis-redis-connection", key: "REDIS_URL" };

function baseProps(overrides: Partial<Parameters<typeof InfisicalApp>[0]> = {}) {
  return {
    naming,
    namespace,
    siteUrl: "https://infisical.example.com",
    secrets: { encryptionKey: "a".repeat(32), authSecret: "b".repeat(32) },
    dbConnectionSecretRef,
    redisConnectionSecretRef,
    ...overrides,
  };
}

describe("InfisicalApp", () => {
  it("creates a Deployment, Service, and generated app Secret by default", () => {
    const app = InfisicalApp(baseProps());
    expect(app.deployment).toBeDefined();
    expect(app.service).toBeDefined();
    expect(app.appSecret).toBeDefined();
  });

  it("sources ENCRYPTION_KEY/AUTH_SECRET/DB_CONNECTION_URI/REDIS_URL entirely via secretKeyRef", () => {
    const app = InfisicalApp(baseProps());
    const spec = props(app.deployment).spec as any;
    const env = spec.template.spec.containers[0].env as any[];
    for (const name of ["ENCRYPTION_KEY", "AUTH_SECRET", "DB_CONNECTION_URI", "REDIS_URL"]) {
      const entry = env.find((e) => e.name === name);
      expect(entry.value).toBeUndefined();
      expect(entry.valueFrom.secretKeyRef.name).toBeTruthy();
    }
  });

  it("does not include an Ingress by default", () => {
    const app = InfisicalApp(baseProps());
    expect(app.ingress).toBeUndefined();
  });

  it("includes an Ingress when ingress is set, with no cloud-specific annotations", () => {
    const app = InfisicalApp(baseProps({ ingress: { host: "infisical.example.com" } }));
    expect(app.ingress).toBeDefined();
    const spec = props(app.ingress!).spec as any;
    expect(spec.rules[0].host).toBe("infisical.example.com");
    expect(spec.tls[0].hosts).toEqual(["infisical.example.com"]);
  });

  it("annotates for cert-manager only when clusterIssuer is set", () => {
    const withIssuer = InfisicalApp(baseProps({ ingress: { host: "infisical.example.com", clusterIssuer: "letsencrypt-prod" } }));
    const withoutIssuer = InfisicalApp(baseProps({ ingress: { host: "infisical.example.com" } }));
    expect((props(withIssuer.ingress!).metadata as any).annotations["cert-manager.io/cluster-issuer"]).toBe("letsencrypt-prod");
    expect((props(withoutIssuer.ingress!).metadata as any).annotations).toBeUndefined();
  });

  it("omits HPA/PDB on the light tier", () => {
    const app = InfisicalApp(baseProps());
    expect(app.hpa).toBeUndefined();
    expect(app.pdb).toBeUndefined();
  });

  it("includes HPA/PDB on production and production-ha", () => {
    const production = InfisicalApp(baseProps({ naming: { ...naming, tier: "production" } }));
    const ha = InfisicalApp(baseProps({ naming: { ...naming, tier: "production-ha" } }));
    expect(production.hpa).toBeDefined();
    expect(production.pdb).toBeDefined();
    expect(ha.hpa).toBeDefined();
    expect(ha.pdb).toBeDefined();
  });

  it("defaults replicas by tier", () => {
    const light = InfisicalApp(baseProps());
    const production = InfisicalApp(baseProps({ naming: { ...naming, tier: "production" } }));
    const ha = InfisicalApp(baseProps({ naming: { ...naming, tier: "production-ha" } }));
    expect((props(light.deployment).spec as any).replicas).toBe(1);
    expect((props(production.deployment).spec as any).replicas).toBe(2);
    expect((props(ha.deployment).spec as any).replicas).toBe(3);
  });

  it("reference-existing secrets mode creates no app Secret and points at the given key names", () => {
    const app = InfisicalApp(
      baseProps({ secrets: { mode: "reference-existing", existingSecretName: "eso-infisical-app" } }),
    );
    expect(app.appSecret).toBeUndefined();
    const spec = props(app.deployment).spec as any;
    const env = spec.template.spec.containers[0].env as any[];
    const encryptionKey = env.find((e) => e.name === "ENCRYPTION_KEY");
    expect(encryptionKey.valueFrom.secretKeyRef).toEqual({ name: "eso-infisical-app", key: "ENCRYPTION_KEY" });
  });

  it("reference-existing secrets mode honors custom key names", () => {
    const app = InfisicalApp(
      baseProps({
        secrets: {
          mode: "reference-existing",
          existingSecretName: "eso-infisical-app",
          encryptionKeyKey: "encryption-key",
          authSecretKey: "auth-secret",
        },
      }),
    );
    const spec = props(app.deployment).spec as any;
    const env = spec.template.spec.containers[0].env as any[];
    expect(env.find((e) => e.name === "ENCRYPTION_KEY").valueFrom.secretKeyRef.key).toBe("encryption-key");
    expect(env.find((e) => e.name === "AUTH_SECRET").valueFrom.secretKeyRef.key).toBe("auth-secret");
  });
});
