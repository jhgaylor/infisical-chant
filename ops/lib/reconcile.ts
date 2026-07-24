/**
 * Reconcile script — on drift, opens a PR with the live `kubectl diff`
 * output, never mutating the cluster. Owned-only by construction: it only
 * ever diffs the manifests *this repo* synthesizes (labeled
 * `app.kubernetes.io/managed-by: chant` by the k8s serializer's ownership
 * marker, `chant.config.ts`'s `ownership` field), so a foreign resource is
 * never touched or reported — the k8s-native equivalent of loomster's
 * `scope: { owned: true }` `ReconcileOp` config, satisfied here just by what
 * `kubectl diff` is ever pointed at.
 */

export function reconcileScript(manifest: string, branchPrefix = "infisical-reconcile"): string {
  return [
    "set -euo pipefail",
    `MANIFEST="${manifest}"`,
    `DIFF=$(kubectl diff -f "$MANIFEST" || true)`,
    `if [ -z "$DIFF" ]; then echo "infisical-reconcile: no drift in $MANIFEST"; exit 0; fi`,
    `BRANCH="${branchPrefix}-$(basename "$MANIFEST" .yaml)-$(date -u +%Y%m%dt%H%M%Sz)"`,
    `git checkout -b "$BRANCH"`,
    `git commit --allow-empty -m "infisical-reconcile: drift detected in $MANIFEST"`,
    `git push origin "$BRANCH"`,
    `gh pr create --title "infisical-reconcile: drift in $MANIFEST" --body "\`\`\`diff\n$DIFF\n\`\`\`" --base main --head "$BRANCH"`,
  ].join("\n");
}
