/**
 * Local-up Op — a real Kubernetes cluster on a laptop via k3d (vanilla K8s
 * in Docker), no cloud account. The "any Kubernetes" equivalent of
 * loomster's Floci-based `just local-up`: instead of emulating a specific
 * cloud, this stands up an actual (if small) real cluster and applies the
 * exact same manifests a production apply would.
 *
 *   INFISICAL_DB_PASSWORD=... INFISICAL_REDIS_PASSWORD=... \
 *   ENCRYPTION_KEY=$(openssl rand -hex 32) AUTH_SECRET=$(openssl rand -hex 32) \
 *   INFISICAL_SITE_URL=http://localhost:8080 \
 *     chant run infisical-local-up
 *
 * Requires Docker + k3d. Not part of `just check` — on-demand, and this repo
 * cannot run it in a sandboxed CI/agent environment with no Docker socket;
 * see `docs/local.md`.
 */

import { Op, phase, k3dUp, build, kubectlApply, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { opRefs } from "./lib/refs";

const naming = namingParamsFromEnv();
const refs = opRefs(naming);
const clusterName = process.env.INFISICAL_K3D_CLUSTER ?? "infisical-local";

const manifests = [
  "dist/infisical-namespace.yaml",
  "dist/infisical-db.yaml",
  "dist/infisical-redis.yaml",
  "dist/infisical-migrate.yaml",
  "dist/infisical-app.yaml",
];

export default Op({
  name: "infisical-local-up",
  overview: `Stand up a local k3d cluster and apply the full Infisical stack (env=${naming.env}, instance=${naming.instance}, namespace=${refs.namespace}).`,
  taskQueue: "infisical-local",
  searchAttributes: { Env: naming.env, Local: "true" },
  phases: [
    phase("Cluster", [k3dUp(clusterName, { ports: ["8080:80@loadbalancer"] })]),
    phase("Build", [build(".", { script: "synth" })]),
    phase(
      "Apply",
      manifests.map((manifest) => kubectlApply(manifest)),
    ),
    phase("Wait", [
      shell(`kubectl rollout status statefulset -l app.kubernetes.io/component=infisical-db -n ${refs.namespace} --timeout=180s`, {
        profile: "k8sWait",
      }),
      shell(`kubectl rollout status statefulset -l app.kubernetes.io/component=infisical-redis -n ${refs.namespace} --timeout=180s`, {
        profile: "k8sWait",
      }),
      shell(`kubectl wait --for=condition=complete job -l app.kubernetes.io/component=infisical-migrate -n ${refs.namespace} --timeout=180s`, {
        profile: "k8sWait",
      }),
      shell(`kubectl rollout status deployment/${refs.appDeploymentName} -n ${refs.namespace} --timeout=180s`, { profile: "k8sWait" }),
    ]),
    phase("Ready", [
      shell(`echo "infisical-local-up: ready — run 'kubectl port-forward -n ${refs.namespace} svc/${refs.appDeploymentName} 8080:80' and open http://localhost:8080"`),
    ]),
  ],
});
