/**
 * Rotate `AUTH_SECRET` (the JWT signing secret) — safe to rotate: it only
 * invalidates active sessions, forcing a re-login. Gated (see
 * `infisical-rotate-auth-secret.op.ts`) purely because it's a production
 * credential change with a user-visible effect, not because it's risky.
 *
 * **Never rotates `ENCRYPTION_KEY`** — Infisical's root encryption key.
 * There is no in-place rotation for it once real secrets exist: every
 * encrypted value in the database is encrypted under that key, and changing
 * it without re-encrypting the whole dataset (a data migration Infisical
 * itself would need to run, out of scope for this starter) orphans every
 * stored secret. This is intentionally the only rotation Op this repo ships.
 */

export interface RotateAuthSecretRefs {
  namespace: string;
  appSecretName: string;
  appDeploymentName: string;
}

export function rotateAuthSecretScript(refs: RotateAuthSecretRefs): string {
  return [
    "set -euo pipefail",
    `NEW_SECRET="\${INFISICAL_NEW_AUTH_SECRET:-$(openssl rand -hex 32)}"`,
    `kubectl patch secret ${refs.appSecretName} -n ${refs.namespace} --type merge -p "{\\"stringData\\":{\\"AUTH_SECRET\\":\\"$NEW_SECRET\\"}}"`,
    `kubectl rollout restart deployment ${refs.appDeploymentName} -n ${refs.namespace}`,
    `kubectl rollout status deployment ${refs.appDeploymentName} -n ${refs.namespace} --timeout=300s`,
    `echo "rotate-auth-secret: AUTH_SECRET rotated, infisical-app restarted — active sessions are now invalid"`,
  ].join("\n");
}
