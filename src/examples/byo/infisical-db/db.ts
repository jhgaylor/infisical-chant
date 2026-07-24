/**
 * BYO-DB example — `reference-existing` pointed at a managed Postgres
 * endpoint's connection Secret, synced into the namespace by (for example)
 * External Secrets Operator. See `../README.md`.
 */

import { InfisicalDb } from "../../../composites/infisical-db";

const naming = { project: "infisical", env: "prod", instance: "a", tier: "production" as const, owner: "platform" };

export const db = InfisicalDb({
  naming,
  namespace: "infisical-prod-a",
  data: {
    mode: "reference-existing",
    existingSecretName: "eso-managed-postgres",
    existingSecretKey: "connectionString",
  },
});
