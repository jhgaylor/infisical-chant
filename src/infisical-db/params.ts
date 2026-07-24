/**
 * Concrete parameter source for the deployable `infisical-db` stack.
 * Everything comes from the environment — nothing hardcoded in this file or
 * the composite (INF001). `INFISICAL_DB_MODE` selects the BYO-DB seam
 * (`../composites/infisical-db.ts`'s `DbDataSeam`): `provision` (default) or
 * `reference-existing`.
 */

import { namingParamsFromEnv } from "../lib/params-env";
import { namespaceFor } from "../lib/naming";
import type { DbDataSeam, DbConnectionSeam } from "../composites/infisical-db";

export const namingParams = namingParamsFromEnv();
export const namespace = namespaceFor(namingParams);

export type DataMode = "provision" | "reference-existing";
const VALID_DATA_MODES: readonly DataMode[] = ["provision", "reference-existing"];

function dataModeFromEnv(): DataMode {
  const raw = process.env.INFISICAL_DB_MODE ?? "provision";
  if (!(VALID_DATA_MODES as readonly string[]).includes(raw)) {
    throw new Error(`infisical-db: INFISICAL_DB_MODE must be one of ${VALID_DATA_MODES.join(", ")}, got "${raw}"`);
  }
  return raw as DataMode;
}

export const dataMode = dataModeFromEnv();

/** Master password — required for `mode: "provision"`. No default: never hardcode. */
export const password = process.env.INFISICAL_DB_PASSWORD;
export const database = process.env.INFISICAL_DB_NAME;
export const username = process.env.INFISICAL_DB_USERNAME;
export const image = process.env.INFISICAL_DB_IMAGE;
export const storageSize = process.env.INFISICAL_DB_STORAGE_SIZE;
export const storageClassName = process.env.INFISICAL_DB_STORAGE_CLASS;

/** `mode: "reference-existing"` inputs — an external Postgres this stack does not own (e.g. RDS/CloudSQL/Azure Postgres, synced in by External Secrets Operator). */
export const existingSecretName = process.env.INFISICAL_DB_EXISTING_SECRET_NAME;
export const existingSecretKey = process.env.INFISICAL_DB_EXISTING_SECRET_KEY;

export function buildData(): DbDataSeam {
  if (dataMode === "reference-existing") {
    if (!existingSecretName) {
      throw new Error("infisical-db: INFISICAL_DB_MODE=reference-existing requires INFISICAL_DB_EXISTING_SECRET_NAME");
    }
    return {
      mode: "reference-existing",
      existingSecretName,
      ...(existingSecretKey ? { existingSecretKey } : {}),
    };
  }

  if (!password) {
    throw new Error("infisical-db: INFISICAL_DB_PASSWORD is required when INFISICAL_DB_MODE=provision (default)");
  }

  return {
    mode: "provision",
    password,
    ...(database ? { database } : {}),
    ...(username ? { username } : {}),
    ...(image ? { image } : {}),
    ...(storageSize ? { storageSize } : {}),
    ...(storageClassName ? { storageClassName } : {}),
  };
}

/**
 * The `data` seam minus the password — everything `infisical-migrate`/
 * `infisical-app`'s own `params.ts` need to resolve `infisical-db`'s
 * `connectionSecretRef` themselves, without touching `INFISICAL_DB_PASSWORD`
 * at all. See `../composites/infisical-db.ts`'s `DbConnectionSeam`.
 */
export function connectionSeam(): DbConnectionSeam {
  if (dataMode === "reference-existing") {
    if (!existingSecretName) {
      throw new Error("infisical-db: INFISICAL_DB_MODE=reference-existing requires INFISICAL_DB_EXISTING_SECRET_NAME");
    }
    return { mode: "reference-existing", existingSecretName, ...(existingSecretKey ? { existingSecretKey } : {}) };
  }
  return { mode: "provision" };
}
