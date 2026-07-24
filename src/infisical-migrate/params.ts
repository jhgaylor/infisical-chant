/**
 * Concrete parameter source for the deployable `infisical-migrate` stack.
 * Needs `infisical-db`'s `connectionSecretRef` only — resolved by calling
 * `../infisical-db/params.ts`'s `connectionSeam()` (mode + existing-secret
 * pointer, never the password) through
 * `infisicalDbConnectionSecretRef(...)`, not a live lookup into that stack's
 * own build. See `../composites/infisical-db.ts`'s docstring on that
 * function for why this is the Kubernetes-native replacement for chant's
 * AWS-oriented `stackOutput(...)`.
 */

import { namingParamsFromEnv } from "../lib/params-env";
import { namespaceFor } from "../lib/naming";
import { infisicalDbConnectionSecretRef } from "../composites/infisical-db";
import * as dbParams from "../infisical-db/params";

export const namingParams = namingParamsFromEnv();
export const namespace = namespaceFor(namingParams);

export const dbConnectionSecretRef = infisicalDbConnectionSecretRef(namingParams, dbParams.connectionSeam());

export const image = process.env.INFISICAL_MIGRATE_IMAGE;
/** Comma-separated argv, e.g. "node,migrate.js". Default: `npm run migration:latest` (see `../composites/infisical-migrate.ts`). */
export const command = process.env.INFISICAL_MIGRATION_COMMAND?.split(",");
