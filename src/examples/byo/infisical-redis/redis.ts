/**
 * BYO-cache example — `reference-existing` pointed at a managed Redis
 * endpoint's connection Secret. See `../README.md`.
 */

import { InfisicalRedis } from "../../../composites/infisical-redis";

const naming = { project: "infisical", env: "prod", instance: "a", tier: "production" as const, owner: "platform" };

export const redis = InfisicalRedis({
  naming,
  namespace: "infisical-prod-a",
  data: {
    mode: "reference-existing",
    existingSecretName: "eso-managed-redis",
    existingSecretKey: "url",
  },
});
