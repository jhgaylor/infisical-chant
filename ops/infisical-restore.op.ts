/**
 * Restore Op — gated cutover: scales `infisical-app` down, drops and
 * reloads the live database from a named backup file, scales it back up.
 * Destructive (overwrites the current database), so this gates on approval
 * unlike `infisical-restore-drill.op.ts`'s non-destructive dry run.
 *
 *   INFISICAL_RESTORE_FILE=./backups/infisical-20260101t000000z.sql.gz chant run infisical-restore --temporal
 *   chant run signal infisical-restore approve-infisical-restore
 */

import { Op, phase, gate, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { opRefs } from "./lib/refs";
import { restoreScript } from "./lib/restore";

const naming = namingParamsFromEnv();
const refs = opRefs(naming);
const database = process.env.INFISICAL_DB_NAME ?? "infisical";
const username = process.env.INFISICAL_DB_USERNAME ?? "infisical";
// Not validated here: `chant build ops` discovers every *.op.ts module in
// one pass (see dist/temporal-manifest.txt), including ones you have no
// intention of running right now — a module-level throw on a missing
// run-specific env var (which backup file, which image tag) would break
// that whole batch build. `restoreScript`'s own `[ ! -f ... ]` check is
// where this is actually enforced, at run time.
const backupFile = process.env.INFISICAL_RESTORE_FILE ?? "";

export default Op({
  name: "infisical-restore",
  overview: `Restore ${backupFile || "$INFISICAL_RESTORE_FILE"} and cut over the Infisical deployment (env=${naming.env}, instance=${naming.instance}) to it. Destructive — gated.`,
  taskQueue: "infisical-lifecycle",
  searchAttributes: { Env: naming.env, Restore: "true" },
  phases: [
    phase("Approve", [
      gate("approve-infisical-restore", {
        timeout: "72h",
        description: `Approve restoring ${backupFile} over the live database for env=${naming.env}/instance=${naming.instance} — this overwrites current data.`,
      }),
    ]),
    phase("Restore", [
      shell(
        restoreScript(
          { namespace: refs.namespace, statefulSetName: refs.dbStatefulSetName, appDeploymentName: refs.appDeploymentName, database, username },
          backupFile,
        ),
        { profile: "longInfra" },
      ),
    ]),
  ],
});
