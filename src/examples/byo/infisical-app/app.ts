/**
 * BYO-secrets example — `reference-existing` pointed at an operator-managed
 * Secret for `ENCRYPTION_KEY`/`AUTH_SECRET`, composed against the two
 * `reference-existing` connection Secrets from `../infisical-db/db.ts` /
 * `../infisical-redis/redis.ts`. See `../README.md`.
 */

import { InfisicalApp } from "../../../composites/infisical-app";
import { infisicalDbConnectionSecretRef } from "../../../composites/infisical-db";
import { infisicalRedisConnectionSecretRef } from "../../../composites/infisical-redis";

const naming = { project: "infisical", env: "prod", instance: "a", tier: "production" as const, owner: "platform" };
const namespace = "infisical-prod-a";

const dbConnectionSecretRef = infisicalDbConnectionSecretRef(naming, {
  mode: "reference-existing",
  existingSecretName: "eso-managed-postgres",
  existingSecretKey: "connectionString",
});

const redisConnectionSecretRef = infisicalRedisConnectionSecretRef(naming, {
  mode: "reference-existing",
  existingSecretName: "eso-managed-redis",
  existingSecretKey: "url",
});

export const app = InfisicalApp({
  naming,
  namespace,
  siteUrl: "https://infisical.example.com",
  dbConnectionSecretRef,
  redisConnectionSecretRef,
  secrets: {
    mode: "reference-existing",
    existingSecretName: "eso-infisical-app-secrets",
    encryptionKeyKey: "encryption-key",
    authSecretKey: "auth-secret",
  },
  ingress: { host: "infisical.example.com", clusterIssuer: "letsencrypt-prod" },
});
