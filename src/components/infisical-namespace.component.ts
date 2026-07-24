import { phase, type Component } from "@intentius/chant/components";

/**
 * The foundational stack every other Infisical component deploys into —
 * Namespace + ResourceQuota + LimitRange + default-deny NetworkPolicy. No
 * `dependsOn`; every other component depends on this one.
 *
 * `infra` archetype — no build, just apply. The manifest is what
 * `chant build src/infisical-namespace --lexicon k8s` synthesizes from
 * `../composites/infisical-namespace.ts`.
 *
 * `kind: "shell"` is the deploy mechanism because the k8s lexicon has no
 * built-in apply verb the way the aws lexicon's `cfn-deploy` is (`chant
 * build` only synthesizes manifests — see `../../docs/naming.md`'s note on
 * how this differs from an AWS/CloudFormation chant project like loomster).
 */
export const infisicalNamespace: Component = {
  name: "infisical-namespace",
  archetype: "infra",
  dependsOn: [],
  deploy: [
    phase("Apply", [
      {
        kind: "shell",
        cmd: "kubectl apply -f dist/infisical-namespace.yaml",
        reason: "k8s lexicon has no built-in deploy verb — kubectl apply is the standard mechanism.",
      },
    ]),
  ],
};
