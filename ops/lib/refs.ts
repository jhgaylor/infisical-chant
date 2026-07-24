/**
 * Deterministic resource-name refs every Op needs — the same naming helper
 * every composite uses (`../../src/lib/naming.ts`), so an Op never
 * hardcodes a name that could drift from what was actually synthesized.
 * Mirrors loomster's `ops/lib/stack-refs.ts`.
 */

import { infisicalNaming, namespaceFor, type InfisicalNamingParams } from "../../src/lib/naming";

export interface OpRefs {
  namespace: string;
  dbStatefulSetName: string;
  dbConnectionSecretName: string;
  redisStatefulSetName: string;
  appDeploymentName: string;
  appSecretName: string;
  migrateManifest: string;
}

export function opRefs(namingParams: InfisicalNamingParams): OpRefs {
  const namespace = namespaceFor(namingParams);
  const db = infisicalNaming(namingParams, "infisical-db");
  const redis = infisicalNaming(namingParams, "infisical-redis");
  const app = infisicalNaming(namingParams, "infisical-app");

  return {
    namespace,
    dbStatefulSetName: db.name("postgres"),
    dbConnectionSecretName: db.name("pg-connection"),
    redisStatefulSetName: redis.name("redis"),
    appDeploymentName: app.name("app"),
    appSecretName: app.name("app-secrets"),
    migrateManifest: "dist/infisical-migrate.yaml",
  };
}
