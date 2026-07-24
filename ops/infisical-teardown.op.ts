/**
 * Teardown Op — gated, owned-only, marker-scoped namespace delete (see
 * `./lib/teardown.ts`'s docstring). One Op regardless of tier — tearing
 * down is a single destructive action, so it always gates.
 *
 *   chant run infisical-teardown --temporal
 *   chant run signal infisical-teardown approve-infisical-teardown
 */

import { Op, phase, gate, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { opRefs } from "./lib/refs";
import { teardownScript } from "./lib/teardown";

const naming = namingParamsFromEnv();
const refs = opRefs(naming);
const stack = process.env.INFISICAL_STACK_NAME ?? "infisical";

export default Op({
  name: "infisical-teardown",
  overview: `Decommission the Infisical deployment (env=${naming.env}, instance=${naming.instance}, namespace=${refs.namespace}): gated, owned-only, marker-scoped namespace delete. No foreign deletes.`,
  taskQueue: "infisical-lifecycle",
  searchAttributes: { Env: naming.env, Teardown: "true" },
  phases: [
    phase("Approve", [
      gate("approve-infisical-teardown", {
        timeout: "72h",
        description: `Approve deleting namespace ${refs.namespace} (env=${naming.env}/instance=${naming.instance}) and everything in it.`,
      }),
    ]),
    phase("Teardown", [shell(teardownScript({ stack, env: naming.env }), { profile: "longInfra" })]),
  ],
});
