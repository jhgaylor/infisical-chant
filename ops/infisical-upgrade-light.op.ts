/**
 * Upgrade Op for the `light` tier — re-run migrations, then roll
 * `infisical-app` to a new image tag. Ungated: `light` is the cheap,
 * disposable tier (see `docs/tiers.md`), so this runs on the local executor
 * with no approval gate — unlike `infisical-upgrade-production.op.ts`.
 *
 *   INFISICAL_UPGRADE_IMAGE=infisical/infisical:1.2.3-postgres chant run infisical-upgrade-light
 */

import { Op, phase, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { opRefs } from "./lib/refs";
import { upgradeScript, upgradeRollbackScript } from "./lib/upgrade";

const naming = namingParamsFromEnv();
const refs = opRefs(naming);
// Not validated here — see infisical-restore.op.ts's note on why a
// run-specific env var isn't enforced at module scope. upgradeScript's own
// `kubectl set image ... =` check fails loudly at run time on an empty tag.
const imageTag = process.env.INFISICAL_UPGRADE_IMAGE ?? "";
const appContainerName = "infisical";

const upgradeRefs = { namespace: refs.namespace, migrateManifest: refs.migrateManifest, appDeploymentName: refs.appDeploymentName, appContainerName };

export default Op({
  name: "infisical-upgrade-light",
  overview: `Upgrade the light-tier Infisical deployment (env=${naming.env}, instance=${naming.instance}) to ${imageTag || "$INFISICAL_UPGRADE_IMAGE"}: migrate, then roll. Ungated, local executor.`,
  taskQueue: "infisical-lifecycle",
  searchAttributes: { Env: naming.env, Upgrade: "true" },
  phases: [phase("Upgrade", [shell(upgradeScript(upgradeRefs, imageTag), { profile: "longInfra" })])],
  onFailure: [phase("Rollback", [shell(upgradeRollbackScript(upgradeRefs), { profile: "longInfra" })])],
});
