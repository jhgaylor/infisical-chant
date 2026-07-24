/**
 * The deployable `infisical-redis` stack — Redis for Infisical's BullMQ
 * queues and caching layer. Same conventions as `../infisical-db/db.ts`.
 */

import { InfisicalRedis } from "../composites/infisical-redis";
import * as params from "./params";

export const redis = InfisicalRedis({ naming: params.namingParams, namespace: params.namespace, data: params.buildData() });
