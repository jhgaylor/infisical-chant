/**
 * The deployable `infisical-namespace` stack — the Namespace + ResourceQuota
 * + LimitRange + default-deny NetworkPolicy every other component deploys
 * into. One `infisicalNamespace(...)` call; no seams (there's nothing to
 * bring-your-own about a namespace itself). See
 * `../composites/infisical-namespace.ts`.
 */

import { infisicalNamespace } from "../composites/infisical-namespace";
import * as params from "./params";

export const ns = infisicalNamespace({ naming: params.namingParams });
