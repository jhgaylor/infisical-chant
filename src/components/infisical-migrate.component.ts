import { phase, type Component } from "@intentius/chant/components";

/**
 * One-shot database migration Job — runs once `infisical-db` is up, before
 * `infisical-app` rolls out. `infra` archetype (a Job, not a long-running
 * service) — no build, just apply. The manifest is what
 * `chant build src/infisical-migrate --lexicon k8s` synthesizes from
 * `../composites/infisical-migrate.ts`.
 *
 * `kubectl apply` on a Job with a fixed name is not itself idempotent across
 * re-runs (an unchanged Job spec can't be "re-applied" once complete) —
 * `just synth && kubectl delete job -l app.kubernetes.io/component=infisical-migrate -n <namespace> --ignore-not-found && kubectl apply -f dist/infisical-migrate.yaml`
 * is the safe re-run form; see the deploy runbook in
 * `skills/infisical-chant/SKILL.md`.
 */
export const infisicalMigrate: Component = {
  name: "infisical-migrate",
  archetype: "infra",
  dependsOn: ["infisical-db"],
  deploy: [
    phase("Apply", [
      {
        kind: "shell",
        cmd: "kubectl apply -f dist/infisical-migrate.yaml",
        reason: "k8s lexicon has no built-in deploy verb — kubectl apply is the standard mechanism.",
      },
      {
        kind: "shell",
        cmd: "kubectl wait --for=condition=complete job -l app.kubernetes.io/component=infisical-migrate -n \"$INFISICAL_NAMESPACE\" --timeout=300s",
        reason: "k8s lexicon has no built-in wait-for-completion verb — kubectl wait is the standard mechanism; the migration must finish before infisical-app starts serving.",
      },
    ]),
  ],
};
