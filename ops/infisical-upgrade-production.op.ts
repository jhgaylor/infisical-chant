/**
 * Upgrade Op for `production`/`production-ha` — same migrate-then-roll
 * sequence as `infisical-upgrade-light.op.ts`, gated behind an approval
 * phase: a production image bump shouldn't run unattended.
 *
 *   INFISICAL_UPGRADE_IMAGE=infisical/infisical:1.2.3-postgres chant run infisical-upgrade-production --temporal
 *   chant run signal infisical-upgrade-production approve-infisical-upgrade-production
 */

import { Op, phase, gate, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { opRefs } from "./lib/refs";
import { upgradeScript, upgradeRollbackScript } from "./lib/upgrade";

const naming = namingParamsFromEnv();
const refs = opRefs(naming);
// Not validated here — see infisical-restore.op.ts's note on why a
// run-specific env var isn't enforced at module scope.
const imageTag = process.env.INFISICAL_UPGRADE_IMAGE ?? "";
const appContainerName = "infisical";

const upgradeRefs = { namespace: refs.namespace, migrateManifest: refs.migrateManifest, appDeploymentName: refs.appDeploymentName, appContainerName };

export default Op({
  name: "infisical-upgrade-production",
  overview: `Upgrade the production Infisical deployment (env=${naming.env}, instance=${naming.instance}) to ${imageTag || "$INFISICAL_UPGRADE_IMAGE"}: migrate, then roll. Gated.`,
  taskQueue: "infisical-lifecycle",
  searchAttributes: { Env: naming.env, Upgrade: "true" },
  phases: [
    phase("Approve", [
      gate("approve-infisical-upgrade-production", {
        timeout: "72h",
        description: `Approve upgrading env=${naming.env}/instance=${naming.instance} to ${imageTag || "$INFISICAL_UPGRADE_IMAGE"}.`,
      }),
    ]),
    phase("Upgrade", [shell(upgradeScript(upgradeRefs, imageTag), { profile: "longInfra" })]),
  ],
  onFailure: [phase("Rollback", [shell(upgradeRollbackScript(upgradeRefs), { profile: "longInfra" })])],
});
