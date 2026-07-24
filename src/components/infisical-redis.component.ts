import { phase, type Component } from "@intentius/chant/components";

/**
 * Redis for Infisical's BullMQ queues and caching layer. `infra` archetype —
 * no build, just apply. The manifest is what
 * `chant build src/infisical-redis --lexicon k8s` synthesizes from
 * `../composites/infisical-redis.ts`.
 *
 * Depends on `infisical-namespace` for the namespace it deploys into.
 */
export const infisicalRedis: Component = {
  name: "infisical-redis",
  archetype: "infra",
  dependsOn: ["infisical-namespace"],
  deploy: [
    phase("Apply", [
      {
        kind: "shell",
        cmd: "kubectl apply -f dist/infisical-redis.yaml",
        reason: "k8s lexicon has no built-in deploy verb — kubectl apply is the standard mechanism.",
      },
    ]),
  ],
};
