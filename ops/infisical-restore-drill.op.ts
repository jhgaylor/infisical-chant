/**
 * Restore-drill Op — restores the latest backup to a throwaway namespace,
 * asserts it comes up healthy, deletes it. Proves the backup restores.
 * Non-destructive, so it runs on the local executor with no gate — unlike
 * `infisical-restore.op.ts`'s gated cutover.
 *
 *   chant run infisical-restore-drill
 */

import { Op, phase, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { restoreDrillScript } from "./lib/restore-drill";

const naming = namingParamsFromEnv();
const database = process.env.INFISICAL_DB_NAME ?? "infisical";
const username = process.env.INFISICAL_DB_USERNAME ?? "infisical";
const image = process.env.INFISICAL_DB_IMAGE ?? "postgres:16-alpine";

export default Op({
  name: "infisical-restore-drill",
  overview: `Restore-drill for the Infisical deployment (env=${naming.env}, instance=${naming.instance}): restores the latest backup to a throwaway namespace, verifies it, deletes it. Non-destructive, ungated, local executor.`,
  taskQueue: "infisical-lifecycle",
  searchAttributes: { Env: naming.env },
  phases: [phase("RestoreDrill", [shell(restoreDrillScript({ database, username, image }), { profile: "longInfra" })])],
});
