/**
 * Watch Op — drift detection via `kubectl diff` against freshly-synthesized
 * manifests (see `./lib/watch.ts`'s docstring for why this isn't
 * loomster's `chant lifecycle diff --live`). Every tier watches. Ungated —
 * read-only.
 *
 *   chant run infisical-watch
 */

import { Op, phase, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { watchScript } from "./lib/watch";

const naming = namingParamsFromEnv();

export default Op({
  name: "infisical-watch",
  overview: `Drift check for the Infisical deployment (env=${naming.env}, instance=${naming.instance}) via kubectl diff. Read-only, ungated.`,
  taskQueue: "infisical-lifecycle",
  searchAttributes: { Env: naming.env, Watch: "true" },
  phases: [phase("Diff", [shell(watchScript(), { profile: "k8sWait" })])],
});
