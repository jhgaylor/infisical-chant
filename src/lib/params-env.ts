/**
 * Shared environment-variable parameter source every deployable stack's
 * `params.ts` (and every lifecycle Op under `ops/`) reads from — one
 * `INFISICAL_TIER`/`INFISICAL_ENV`/... parse, not five copies of the same
 * validation.
 */

import type { InfisicalNamingParams, Tier } from "./naming";

const VALID_TIERS: readonly Tier[] = ["light", "production", "production-ha"];

function tierFromEnv(): Tier {
  const raw = process.env.INFISICAL_TIER ?? "light";
  if (!(VALID_TIERS as readonly string[]).includes(raw)) {
    throw new Error(`INFISICAL_TIER must be one of ${VALID_TIERS.join(", ")}, got "${raw}"`);
  }
  return raw as Tier;
}

/** Reads `INFISICAL_{PROJECT,ENV,INSTANCE,TIER,OWNER}` — the one naming-parameter source every stack and Op shares. */
export function namingParamsFromEnv(): InfisicalNamingParams {
  return {
    project: process.env.INFISICAL_PROJECT ?? "infisical",
    env: process.env.INFISICAL_ENV ?? "dev",
    instance: process.env.INFISICAL_INSTANCE ?? "a",
    tier: tierFromEnv(),
    owner: process.env.INFISICAL_OWNER ?? "platform",
  };
}
