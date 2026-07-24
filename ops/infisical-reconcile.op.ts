/**
 * Reconcile Op — on drift, opens a cloud-to-code PR per drifted manifest
 * (owned-only, never mutates the cluster — see `./lib/reconcile.ts`'s
 * docstring). `production`/`production-ha` only, matching loomster's own
 * `loom-reconcile` gating (a `light` deployment isn't worth a PR-per-drift
 * workflow). Ungated itself (it only opens PRs, never applies).
 *
 *   chant run infisical-reconcile
 */

import { Op, phase, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { WATCHED_MANIFESTS } from "./lib/watch";
import { reconcileScript } from "./lib/reconcile";

const naming = namingParamsFromEnv();

const steps = WATCHED_MANIFESTS.map((manifest) => shell(reconcileScript(manifest), { profile: "longInfra" }));

export default Op({
  name: "infisical-reconcile",
  overview: `Reconcile drift for the Infisical deployment (env=${naming.env}, instance=${naming.instance}): opens a PR per drifted manifest. production/production-ha only. Never mutates the cluster.`,
  taskQueue: "infisical-lifecycle",
  searchAttributes: { Env: naming.env, Reconcile: "true" },
  phases: [phase("Reconcile", steps)],
});
