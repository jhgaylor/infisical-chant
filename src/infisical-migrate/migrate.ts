/**
 * The deployable `infisical-migrate` stack — a one-shot Job that runs
 * Infisical's database migrations. Deploy this after `infisical-db` and
 * before (or as an init step alongside) `infisical-app`'s rollout — see the
 * deploy sequence in `skills/infisical-chant/SKILL.md`.
 */

import { InfisicalMigrate } from "../composites/infisical-migrate";
import * as params from "./params";

export const migrate = InfisicalMigrate({
  naming: params.namingParams,
  namespace: params.namespace,
  dbConnectionSecretRef: params.dbConnectionSecretRef,
  ...(params.image ? { image: params.image } : {}),
  ...(params.command ? { command: params.command } : {}),
});
