import type { ChantConfig } from "@intentius/chant";

// Infisical's own footprint (Deployment/Service/Ingress/StatefulSet/Job) is
// standard Kubernetes — the k8s lexicon types all of it, no synthesis gap.
// `temporal` is read for the lifecycle Ops under `ops/` (backup, restore,
// seed, watch/reconcile, rotate, teardown, local-up/down via k3d).
const infisicalEnv = process.env.INFISICAL_ENV ?? "dev";

export default {
  lexicons: ["k8s", "temporal"],
  // Scope whole-project discovery (bare `chant lifecycle diff|snapshot`) to
  // `src/`, so it never walks `ops/` (plain Temporal workflow code, not
  // composite source) or `docs/` fixtures.
  sourceDir: "src",
  // Whatever INFISICAL_ENV this build/lint/lifecycle invocation targets is
  // the only allowed environment — one deployment at a time per checkout,
  // same convention every src/*/params.ts file follows.
  environments: [infisicalEnv],
  // Stamps a chant ownership marker (labels `chant.io/managed-by`,
  // `chant.io/stack`, `chant.io/env`) onto every supported resource, so
  // `infisical-reconcile`'s owned-only scope and `infisical-teardown`'s
  // marker-scoped deletes never touch a resource this project doesn't own.
  ownership: { stack: "infisical", env: infisicalEnv },
  lint: {
    overrides: [
      {
        // chant's EVL rules keep composite/component authoring code (`new
        // Xxx(...)` resource constructors under src/composites/**,
        // src/components/**, *.component.ts) statically evaluable, but they
        // scan every spread/property-access/control-flow in a file, not just
        // ones feeding a resource constructor — so they also flag the plain
        // data-shaping code everywhere else, per chant's own documented
        // convention (see loomster's chant.config.ts, the reference this
        // project follows). src/lib/**, .chant/rules/**, and ops/** are
        // plain runtime helpers (the naming helper, project-local lint
        // rules, the lifecycle Ops' Temporal workflow-definition code);
        // src/infisical-*/** (excluding composites/components, matched
        // separately below) are the deployable-stack entrypoints
        // (params.ts/db.ts/app.ts/...) — they call a composite, but declare
        // zero resource constructors of their own. None of this is a
        // composite property expression, so it's out of scope.
        files: ["src/lib/**", ".chant/rules/**", "ops/**", "src/infisical-*/**"],
        rules: { EVL001: "off", EVL003: "off", EVL004: "off" },
      },
    ],
  },
} satisfies ChantConfig;
