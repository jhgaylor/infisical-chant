/**
 * Concrete parameter source for the deployable `infisical-namespace` stack.
 * Everything comes from the environment (INF001's spirit) — no literal
 * project/env/instance/tier anywhere in this file or the composite.
 */

import { namingParamsFromEnv } from "../lib/params-env";

export const namingParams = namingParamsFromEnv();
