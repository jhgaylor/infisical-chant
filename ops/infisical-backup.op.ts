/**
 * Backup Op — an on-demand or scheduled Postgres backup, independent of the
 * upgrade path. Additive and non-destructive, so it runs on the local
 * executor with no gate.
 *
 *   chant run infisical-backup
 *
 * Scheduling is a separate trigger host: `.github/workflows/backup.yml` runs
 * this on a daily cron (inert until opted in), the same CI-cron pattern
 * `watch.yml`/`reconcile.yml` use.
 */

import { Op, phase, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { opRefs } from "./lib/refs";
import { backupSnapshotScript } from "./lib/backup";

const naming = namingParamsFromEnv();
const refs = opRefs(naming);
const database = process.env.INFISICAL_DB_NAME ?? "infisical";
const username = process.env.INFISICAL_DB_USERNAME ?? "infisical";

export default Op({
  name: "infisical-backup",
  overview: `Postgres backup for the Infisical deployment (env=${naming.env}, instance=${naming.instance}). Additive, ungated, local executor.`,
  taskQueue: "infisical-lifecycle",
  searchAttributes: { Env: naming.env, Backup: "true" },
  phases: [
    phase("Snapshot", [
      shell(backupSnapshotScript({ namespace: refs.namespace, statefulSetName: refs.dbStatefulSetName, database, username }), {
        profile: "longInfra",
      }),
    ]),
  ],
});
