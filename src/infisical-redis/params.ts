/**
 * Concrete parameter source for the deployable `infisical-redis` stack.
 * Same conventions as `../infisical-db/params.ts`.
 */

import { namingParamsFromEnv } from "../lib/params-env";
import { namespaceFor } from "../lib/naming";
import type { RedisDataSeam, RedisConnectionSeam } from "../composites/infisical-redis";

export const namingParams = namingParamsFromEnv();
export const namespace = namespaceFor(namingParams);

export type DataMode = "provision" | "reference-existing";
const VALID_DATA_MODES: readonly DataMode[] = ["provision", "reference-existing"];

function dataModeFromEnv(): DataMode {
  const raw = process.env.INFISICAL_REDIS_MODE ?? "provision";
  if (!(VALID_DATA_MODES as readonly string[]).includes(raw)) {
    throw new Error(`infisical-redis: INFISICAL_REDIS_MODE must be one of ${VALID_DATA_MODES.join(", ")}, got "${raw}"`);
  }
  return raw as DataMode;
}

export const dataMode = dataModeFromEnv();

/** `requirepass` value — required for `mode: "provision"`. No default: never hardcode. */
export const password = process.env.INFISICAL_REDIS_PASSWORD;
export const image = process.env.INFISICAL_REDIS_IMAGE;
export const storageSize = process.env.INFISICAL_REDIS_STORAGE_SIZE;
export const storageClassName = process.env.INFISICAL_REDIS_STORAGE_CLASS;

/** `mode: "reference-existing"` inputs — an external Redis this stack does not own (e.g. Elasticache/Memorystore/Azure Cache). */
export const existingSecretName = process.env.INFISICAL_REDIS_EXISTING_SECRET_NAME;
export const existingSecretKey = process.env.INFISICAL_REDIS_EXISTING_SECRET_KEY;

export function buildData(): RedisDataSeam {
  if (dataMode === "reference-existing") {
    if (!existingSecretName) {
      throw new Error("infisical-redis: INFISICAL_REDIS_MODE=reference-existing requires INFISICAL_REDIS_EXISTING_SECRET_NAME");
    }
    return {
      mode: "reference-existing",
      existingSecretName,
      ...(existingSecretKey ? { existingSecretKey } : {}),
    };
  }

  if (!password) {
    throw new Error("infisical-redis: INFISICAL_REDIS_PASSWORD is required when INFISICAL_REDIS_MODE=provision (default)");
  }

  return {
    mode: "provision",
    password,
    ...(image ? { image } : {}),
    ...(storageSize ? { storageSize } : {}),
    ...(storageClassName ? { storageClassName } : {}),
  };
}

/** The `data` seam minus the password — see `../infisical-db/params.ts`'s `connectionSeam`, same reasoning. */
export function connectionSeam(): RedisConnectionSeam {
  if (dataMode === "reference-existing") {
    if (!existingSecretName) {
      throw new Error("infisical-redis: INFISICAL_REDIS_MODE=reference-existing requires INFISICAL_REDIS_EXISTING_SECRET_NAME");
    }
    return { mode: "reference-existing", existingSecretName, ...(existingSecretKey ? { existingSecretKey } : {}) };
  }
  return { mode: "provision" };
}
