import { phase, type Component } from "@intentius/chant/components";

/**
 * Postgres for Infisical's app data (chant#887-style data tier, scoped to
 * k8s). `infra` archetype — no build, just apply. The manifest is what
 * `chant build src/infisical-db --lexicon k8s` synthesizes from
 * `../composites/infisical-db.ts`.
 *
 * Depends on `infisical-namespace` for the namespace it deploys into.
 */
export const infisicalDb: Component = {
  name: "infisical-db",
  archetype: "infra",
  dependsOn: ["infisical-namespace"],
  deploy: [
    phase("Apply", [
      {
        kind: "shell",
        cmd: "kubectl apply -f dist/infisical-db.yaml",
        reason: "k8s lexicon has no built-in deploy verb — kubectl apply is the standard mechanism.",
      },
    ]),
  ],
};
