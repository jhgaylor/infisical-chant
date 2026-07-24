/**
 * The deployable `infisical-db` stack — Postgres for Infisical's app data.
 * One `InfisicalDb(...)` call; `data.mode` defaults to "provision" (see
 * `../composites/infisical-db.ts`). Assembles the `data` seam from
 * `./params.ts` — this file has zero resource constructors of its own, so
 * none of chant's EVL rules apply to it.
 */

import { InfisicalDb } from "../composites/infisical-db";
import * as params from "./params";

export const db = InfisicalDb({ naming: params.namingParams, namespace: params.namespace, data: params.buildData() });
