/**
 * Bootstrap script for a fresh Infisical deployment — the on-demand
 * counterpart to `infisical-seed.op.ts`. A pure, unit-testable script
 * builder the Op's `shell()` step runs, same convention loomster's
 * `ops/lib/seed.ts` follows: everything computable at build time (the base
 * URL, the admin email/org name) is baked into the script; everything that
 * can only be known at run time (whether an admin already exists) is
 * ordinary shell control flow.
 *
 * Infisical seeds nothing on first boot — there is no default org/admin, so
 * the Security screen's login is unusable until one exists. This drives
 * Infisical's own `/api/v1/admin/bootstrap` endpoint (idempotent: it
 * 400s once an instance admin already exists, which this script treats as
 * success) — never a direct database write, matching loomster's own
 * "seed through Loom's API, never the DB" guardrail.
 */

export interface SeedRefs {
  /** Infisical's own base URL. Default: the in-cluster Service DNS name. */
  baseUrl: string;
  adminEmail: string;
  organizationName: string;
}

export function bootstrapScript(refs: SeedRefs): string {
  return [
    "set -euo pipefail",
    `BASE="${refs.baseUrl}"`,
    `if [ -z "\${INFISICAL_SEED_ADMIN_PASSWORD:-}" ]; then echo "infisical-seed: INFISICAL_SEED_ADMIN_PASSWORD is required" >&2; exit 1; fi`,
    `RESP=$(curl -fsS -w '\\n%{http_code}' -X POST "$BASE/api/v1/admin/bootstrap" -H 'Content-Type: application/json' \\`,
    `  -d "{\\"email\\":\\"${refs.adminEmail}\\",\\"password\\":\\"$INFISICAL_SEED_ADMIN_PASSWORD\\",\\"organization\\":\\"${refs.organizationName}\\"}" || true)`,
    `STATUS=$(echo "$RESP" | tail -n1)`,
    `if [ "$STATUS" = "200" ] || [ "$STATUS" = "201" ]; then`,
    `  echo "infisical-seed: bootstrapped admin org '${refs.organizationName}' (${refs.adminEmail})"`,
    `elif [ "$STATUS" = "400" ] || [ "$STATUS" = "409" ]; then`,
    `  echo "infisical-seed: instance already bootstrapped, nothing to do"`,
    `else`,
    `  echo "infisical-seed: bootstrap request failed (HTTP $STATUS)" >&2`,
    `  exit 1`,
    `fi`,
  ].join("\n");
}
