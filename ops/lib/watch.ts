/**
 * Drift-check script — the k8s-native counterpart to loomster's `chant
 * lifecycle diff --live` (CloudFormation-specific; there is no live-stack
 * equivalent for the k8s lexicon, so this drives `kubectl diff` directly per
 * the chant-k8s skill's own guidance). Synthesizes fresh manifests, then
 * diffs each against the live cluster. `kubectl diff` exits `0` (no drift),
 * `1` (drift found — not a script failure, the signal this Op exists to
 * surface), or `>1` (a real error, e.g. can't reach the cluster) — this
 * script's own exit code passes through exactly `>1`, and prints which
 * components drifted for `infisical-reconcile` (or a human) to act on.
 */

export const WATCHED_MANIFESTS = [
  "dist/infisical-namespace.yaml",
  "dist/infisical-db.yaml",
  "dist/infisical-redis.yaml",
  "dist/infisical-app.yaml",
] as const;

export function watchScript(manifests: readonly string[] = WATCHED_MANIFESTS): string {
  const lines = ["set -uo pipefail", "npx chant build src --components", 'DRIFTED=""'];
  for (const manifest of manifests) {
    lines.push(
      `if [ -f "${manifest}" ]; then`,
      `  kubectl diff -f "${manifest}" > /dev/null 2>/tmp/diff-err; CODE=$?`,
      `  if [ "$CODE" -eq 1 ]; then DRIFTED="$DRIFTED ${manifest}"; fi`,
      `  if [ "$CODE" -gt 1 ]; then echo "infisical-watch: kubectl diff failed for ${manifest}" >&2; cat /tmp/diff-err >&2; exit "$CODE"; fi`,
      `fi`,
    );
  }
  lines.push(
    'if [ -n "$DRIFTED" ]; then echo "infisical-watch: drift detected in:$DRIFTED"; else echo "infisical-watch: no drift"; fi',
  );
  return lines.join("\n");
}
