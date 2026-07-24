/**
 * Local-down Op — tear down the k3d cluster `infisical-local-up.op.ts`
 * created. Idempotent: `k3dDown` no-ops if the cluster doesn't exist.
 *
 *   chant run infisical-local-down
 */

import { Op, phase, k3dDown } from "@intentius/chant-lexicon-temporal";

const clusterName = process.env.INFISICAL_K3D_CLUSTER ?? "infisical-local";

export default Op({
  name: "infisical-local-down",
  overview: `Delete the local k3d cluster '${clusterName}'.`,
  taskQueue: "infisical-local",
  searchAttributes: { Local: "true" },
  phases: [phase("Down", [k3dDown(clusterName)])],
});
