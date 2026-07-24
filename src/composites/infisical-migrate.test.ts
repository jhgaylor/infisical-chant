import { describe, expect, it } from "vitest";
import { InfisicalMigrate } from "./infisical-migrate";
import { props } from "./test-helpers";

const naming = { project: "infisical", env: "dev", instance: "a", tier: "light" as const, owner: "platform" };
const namespace = "infisical-dev-a";
const dbConnectionSecretRef = { name: "infisical-dev-a-infisical-db-pg-connection", key: "DB_CONNECTION_URI" };

describe("InfisicalMigrate", () => {
  it("creates a Job named via the shared naming helper", () => {
    const { job } = InfisicalMigrate({ naming, namespace, dbConnectionSecretRef });
    expect(props(job).metadata).toMatchObject({ name: "infisical-dev-a-infisical-migrate-migrate", namespace });
  });

  it("sources DB_CONNECTION_URI via secretKeyRef, never a literal", () => {
    const { job } = InfisicalMigrate({ naming, namespace, dbConnectionSecretRef });
    const spec = props(job).spec as any;
    const env = spec.template.spec.containers[0].env as any[];
    const entry = env.find((e) => e.name === "DB_CONNECTION_URI");
    expect(entry.value).toBeUndefined();
    expect(entry.valueFrom.secretKeyRef).toEqual(dbConnectionSecretRef);
  });

  it("defaults to the migration:latest npm script, overridable", () => {
    const defaultJob = InfisicalMigrate({ naming, namespace, dbConnectionSecretRef }).job;
    expect((props(defaultJob).spec as any).template.spec.containers[0].command).toEqual(["npm", "run", "migration:latest"]);

    const overridden = InfisicalMigrate({ naming, namespace, dbConnectionSecretRef, command: ["node", "migrate.js"] }).job;
    expect((props(overridden).spec as any).template.spec.containers[0].command).toEqual(["node", "migrate.js"]);
  });

  it("sets restartPolicy OnFailure and a finite backoffLimit/ttl", () => {
    const { job } = InfisicalMigrate({ naming, namespace, dbConnectionSecretRef });
    const spec = props(job).spec as any;
    expect(spec.template.spec.restartPolicy).toBe("OnFailure");
    expect(spec.backoffLimit).toBe(3);
    expect(spec.ttlSecondsAfterFinished).toBe(300);
  });
});
