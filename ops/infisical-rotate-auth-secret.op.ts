/**
 * Rotate-AUTH_SECRET Op — gated (a production credential change with a
 * user-visible effect: it invalidates active sessions). Never touches
 * `ENCRYPTION_KEY` — see `./lib/rotate-auth-secret.ts`'s docstring for why
 * that key has no safe in-place rotation.
 *
 *   chant run infisical-rotate-auth-secret --temporal
 *   chant run signal infisical-rotate-auth-secret approve-infisical-rotate-auth-secret
 */

import { Op, phase, gate, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { opRefs } from "./lib/refs";
import { rotateAuthSecretScript } from "./lib/rotate-auth-secret";

const naming = namingParamsFromEnv();
const refs = opRefs(naming);

export default Op({
  name: "infisical-rotate-auth-secret",
  overview: `Rotate AUTH_SECRET for the Infisical deployment (env=${naming.env}, instance=${naming.instance}) and restart infisical-app. Invalidates active sessions. Gated.`,
  taskQueue: "infisical-lifecycle",
  searchAttributes: { Env: naming.env, Rotate: "true" },
  phases: [
    phase("Approve", [
      gate("approve-infisical-rotate-auth-secret", {
        timeout: "72h",
        description: `Approve rotating AUTH_SECRET for env=${naming.env}/instance=${naming.instance} — active sessions will be invalidated.`,
      }),
    ]),
    phase("Rotate", [
      shell(rotateAuthSecretScript({ namespace: refs.namespace, appSecretName: refs.appSecretName, appDeploymentName: refs.appDeploymentName }), {
        profile: "longInfra",
      }),
    ]),
  ],
});
