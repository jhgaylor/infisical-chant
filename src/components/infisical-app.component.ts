import { phase, type Component } from "@intentius/chant/components";

/**
 * Infisical's own container (backend API + built frontend), a Service, and
 * optionally an Ingress. `service` archetype. The manifest is what
 * `chant build src/infisical-app --lexicon k8s` synthesizes from
 * `../composites/infisical-app.ts`.
 *
 * Depends on `infisical-db`/`infisical-redis` (their connection Secrets) and
 * `infisical-migrate` (the app must not serve traffic against an
 * un-migrated schema).
 */
export const infisicalApp: Component = {
  name: "infisical-app",
  archetype: "service",
  dependsOn: ["infisical-db", "infisical-redis", "infisical-migrate"],
  deploy: [
    phase("Apply", [
      {
        kind: "shell",
        cmd: "kubectl apply -f dist/infisical-app.yaml",
        reason: "k8s lexicon has no built-in deploy verb — kubectl apply is the standard mechanism.",
      },
      {
        kind: "shell",
        cmd: "kubectl rollout status deployment -l app.kubernetes.io/component=infisical-app -n \"$INFISICAL_NAMESPACE\" --timeout=300s",
        reason: "k8s lexicon has no built-in wait-for-rollout verb — kubectl rollout status is the standard mechanism.",
      },
    ]),
  ],
};
