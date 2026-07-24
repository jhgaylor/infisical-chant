/**
 * infisical-app composite.
 *
 * Infisical's own container (the official image serves backend API + built
 * frontend from one process) as a Deployment + Service + optional Ingress,
 * plus tier-gated HorizontalPodAutoscaler/PodDisruptionBudget.
 *
 * Hand-composed from `../generated` primitives rather than the k8s lexicon's
 * `WebApp`/`ConfiguredApp` composites: this needs both an Ingress (WebApp
 * has one, ConfiguredApp doesn't) *and* every sensitive value sourced via
 * `valueFrom.secretKeyRef` on a *named* key (ConfiguredApp's `envFrom` can
 * only import a whole Secret's keys verbatim, which breaks the moment a BYO
 * secret — `infisical-db`/`infisical-redis`'s `reference-existing` seam, or
 * this composite's own — names its key something other than the exact env
 * var name Infisical expects). Neither pre-built composite covers both, so
 * this one hand-rolls the container/env wiring the same way
 * `./infisical-db.ts`/`./infisical-redis.ts` do.
 *
 * Seams:
 * - `secrets` (BYO secret management): `generate | reference-existing`.
 *   `reference-existing` points at an operator-managed Secret (External
 *   Secrets Operator, Sealed Secrets, SOPS, ...) instead of a Secret this
 *   composite creates from a plain env var. **Recommended for
 *   `production`/`production-ha`** — `ENCRYPTION_KEY` is Infisical's root
 *   encryption key; there is no safe in-place rotation of it once real
 *   secrets exist (see the guardrail in `../../docs/adoption.md` and
 *   `skills/infisical-chant/SKILL.md`), so it belongs in a real secret
 *   manager, not a value passed through this repo's own env.
 * - `ingress` (BYO ingress): omit it entirely to run ClusterIP-only, behind
 *   whatever ingress/gateway the cluster already has (a service mesh Gateway,
 *   a hand-written Ingress, port-forward for a smoke test). When set, this
 *   composite emits a plain `networking.k8s.io/v1` `Ingress` with no
 *   cloud-specific annotations — swap in the k8s lexicon's `AlbIngress`/
 *   `GceIngress`/`AgicIngress`/`GkeGateway` composite instead for a
 *   cloud-managed load balancer (see `../../docs/adoption.md`).
 */

import { Composite } from "@intentius/chant";
import { Deployment, Service, Ingress, Secret, HorizontalPodAutoscaler, PodDisruptionBudget, PodDisruptionBudgetSpec, LabelSelector } from "@intentius/chant-lexicon-k8s";
import { infisicalNaming, type InfisicalNamingParams, type Tier } from "../lib/naming";
import type { SecretKeyRef } from "./infisical-db";

export interface InfisicalAppGenerateSecrets {
  mode?: "generate";
  /** Infisical's root encryption key (32-byte hex). Required, no default: never hardcode. Not safely rotatable in place once real secrets exist. */
  encryptionKey: string;
  /** JWT signing secret. Required, no default. Safe to rotate (invalidates active sessions only). */
  authSecret: string;
}

export interface InfisicalAppReferenceExistingSecrets {
  mode: "reference-existing";
  /** Name of a pre-existing Secret (e.g. synced by External Secrets Operator) holding the encryption key + auth secret. */
  existingSecretName: string;
  /** Key within that Secret holding `ENCRYPTION_KEY`. Default: "ENCRYPTION_KEY". */
  encryptionKeyKey?: string;
  /** Key within that Secret holding `AUTH_SECRET`. Default: "AUTH_SECRET". */
  authSecretKey?: string;
}

export type AppSecretsSeam = InfisicalAppGenerateSecrets | InfisicalAppReferenceExistingSecrets;

export interface InfisicalAppIngress {
  host: string;
  tlsSecretName?: string;
  ingressClassName?: string;
  /** cert-manager ClusterIssuer name — if set, annotates the Ingress for cert-manager's ingress-shim. */
  clusterIssuer?: string;
}

export interface InfisicalAppProps {
  naming: InfisicalNamingParams;
  namespace: string;
  /** Default: "infisical/infisical:latest-postgres". */
  image?: string;
  /** Default: tier-derived (light=1, production=2, production-ha=3). */
  replicas?: number;
  /** Public URL Infisical is served at (`SITE_URL`) — not secret, but required (no default). */
  siteUrl: string;
  /** Default: false. */
  telemetryEnabled?: boolean;
  secrets: AppSecretsSeam;
  dbConnectionSecretRef: SecretKeyRef;
  redisConnectionSecretRef: SecretKeyRef;
  /** Omit to run ClusterIP-only (BYO ingress — see this file's docstring). */
  ingress?: InfisicalAppIngress;
}

const CONTAINER_PORT = 8080;

function tierReplicas(tier: Tier): number {
  if (tier === "light") return 1;
  if (tier === "production") return 2;
  return 3;
}

function buildAppSecret(
  naming: ReturnType<typeof infisicalNaming>,
  namespace: string,
  labels: Record<string, string>,
  secrets: InfisicalAppGenerateSecrets,
): { secret: InstanceType<typeof Secret>; encryptionKeyRef: SecretKeyRef; authSecretRef: SecretKeyRef } {
  const name = naming.name("app-secrets");
  const secret = new Secret({
    metadata: { name, namespace, labels },
    stringData: { ENCRYPTION_KEY: secrets.encryptionKey, AUTH_SECRET: secrets.authSecret },
  });
  return {
    secret,
    encryptionKeyRef: { name, key: "ENCRYPTION_KEY" },
    authSecretRef: { name, key: "AUTH_SECRET" },
  };
}

function buildIngress(
  naming: ReturnType<typeof infisicalNaming>,
  namespace: string,
  labels: Record<string, string>,
  serviceName: string,
  ingress: InfisicalAppIngress,
): InstanceType<typeof Ingress> {
  const name = naming.name("ingress");
  const secretName = ingress.tlsSecretName ?? naming.name("tls");
  const metadataExtra: Record<string, unknown> = ingress.clusterIssuer
    ? { annotations: { "cert-manager.io/cluster-issuer": ingress.clusterIssuer } }
    : {};
  const specExtra: Record<string, unknown> = ingress.ingressClassName ? { ingressClassName: ingress.ingressClassName } : {};
  const rules = [
    {
      host: ingress.host,
      http: { paths: [{ path: "/", pathType: "Prefix", backend: { service: { name: serviceName, port: { number: 80 } } } }] },
    },
  ];
  const tls = [{ hosts: [ingress.host], secretName }];

  const metadata = Object.assign({ name, namespace, labels }, metadataExtra);
  const spec = Object.assign({ rules, tls }, specExtra);

  return new Ingress({ metadata, spec });
}

function buildAutoscaling(
  naming: ReturnType<typeof infisicalNaming>,
  namespace: string,
  labels: Record<string, string>,
  deploymentName: string,
  tier: Tier,
): { hpa: InstanceType<typeof HorizontalPodAutoscaler>; pdb: InstanceType<typeof PodDisruptionBudget> } {
  const maxReplicas = tier === "production" ? 4 : 6;
  const minReplicas = tierReplicas(tier);
  const hpaName = naming.name("hpa");
  const scaleTargetRef = { apiVersion: "apps/v1", kind: "Deployment", name: deploymentName };
  const metrics = [{ type: "Resource", resource: { name: "cpu", target: { type: "Utilization", averageUtilization: 70 } } }];

  const hpa = new HorizontalPodAutoscaler({
    metadata: { name: hpaName, namespace, labels },
    spec: { scaleTargetRef, minReplicas, maxReplicas, metrics },
  });

  const pdbName = naming.name("pdb");
  const pdbSelector = new LabelSelector({ matchLabels: labels });
  const pdbSpec = new PodDisruptionBudgetSpec({ minAvailable: 1, selector: pdbSelector });

  const pdb = new PodDisruptionBudget({
    metadata: { name: pdbName, namespace, labels },
    spec: pdbSpec,
  });

  return { hpa, pdb };
}

export type InfisicalAppResult = {
  deployment: InstanceType<typeof Deployment>;
  service: InstanceType<typeof Service>;
  appSecret?: InstanceType<typeof Secret>;
  ingress?: InstanceType<typeof Ingress>;
  hpa?: InstanceType<typeof HorizontalPodAutoscaler>;
  pdb?: InstanceType<typeof PodDisruptionBudget>;
};

/** Wrapped in `Composite()` so the returned value is a real `CompositeInstance` chant's discovery step recognizes — see `../composites/infisical-db.ts`'s `InfisicalDb` docstring for why. */
export const InfisicalApp = Composite<InfisicalAppProps>((props) => {
  const naming = infisicalNaming(props.naming, "infisical-app");
  const tier = props.naming.tier;
  const namespace = props.namespace;
  const serviceName = naming.name("app", { service: "dnsLabel" });
  const labels = naming.labels({ "app.kubernetes.io/name": serviceName });
  const deploymentName = naming.name("app");
  const image = props.image ?? "infisical/infisical:latest-postgres";
  const replicas = props.replicas ?? tierReplicas(tier);

  const generated = props.secrets.mode !== "reference-existing" ? buildAppSecret(naming, namespace, labels, props.secrets) : undefined;

  const encryptionKeyRef: SecretKeyRef =
    generated?.encryptionKeyRef ??
    { name: (props.secrets as InfisicalAppReferenceExistingSecrets).existingSecretName, key: (props.secrets as InfisicalAppReferenceExistingSecrets).encryptionKeyKey ?? "ENCRYPTION_KEY" };
  const authSecretRef: SecretKeyRef =
    generated?.authSecretRef ??
    { name: (props.secrets as InfisicalAppReferenceExistingSecrets).existingSecretName, key: (props.secrets as InfisicalAppReferenceExistingSecrets).authSecretKey ?? "AUTH_SECRET" };

  const container: Record<string, unknown> = {
    name: "infisical",
    image,
    imagePullPolicy: "IfNotPresent",
    securityContext: { runAsNonRoot: true, allowPrivilegeEscalation: false, capabilities: { drop: ["ALL"] } },
    ports: [{ containerPort: CONTAINER_PORT, name: "http" }],
    env: [
      { name: "SITE_URL", value: props.siteUrl },
      { name: "TELEMETRY_ENABLED", value: String(props.telemetryEnabled ?? false) },
      { name: "NODE_ENV", value: "production" },
      { name: "DB_CONNECTION_URI", valueFrom: { secretKeyRef: { name: props.dbConnectionSecretRef.name, key: props.dbConnectionSecretRef.key } } },
      { name: "REDIS_URL", valueFrom: { secretKeyRef: { name: props.redisConnectionSecretRef.name, key: props.redisConnectionSecretRef.key } } },
      { name: "ENCRYPTION_KEY", valueFrom: { secretKeyRef: { name: encryptionKeyRef.name, key: encryptionKeyRef.key } } },
      { name: "AUTH_SECRET", valueFrom: { secretKeyRef: { name: authSecretRef.name, key: authSecretRef.key } } },
    ],
    resources: {
      requests: { cpu: "250m", memory: "256Mi" },
      limits: { cpu: "1", memory: "1Gi" },
    },
    readinessProbe: { httpGet: { path: "/api/status", port: CONTAINER_PORT }, initialDelaySeconds: 10, periodSeconds: 10 },
    livenessProbe: { httpGet: { path: "/api/status", port: CONTAINER_PORT }, initialDelaySeconds: 20, periodSeconds: 20 },
  };

  const deployment = new Deployment({
    metadata: { name: deploymentName, namespace, labels },
    spec: {
      replicas,
      selector: { matchLabels: labels },
      template: { metadata: { labels }, spec: { containers: [container] } },
    },
  });

  const service = new Service({
    metadata: { name: serviceName, namespace, labels },
    spec: { selector: labels, ports: [{ port: 80, targetPort: CONTAINER_PORT, name: "http" }] },
  });

  const ingress = props.ingress ? buildIngress(naming, namespace, labels, serviceName, props.ingress) : undefined;
  const autoscaling = tier !== "light" ? buildAutoscaling(naming, namespace, labels, deploymentName, tier) : undefined;

  return {
    deployment,
    service,
    ...(generated?.secret ? { appSecret: generated.secret } : {}),
    ...(ingress ? { ingress } : {}),
    ...(autoscaling ? { hpa: autoscaling.hpa, pdb: autoscaling.pdb } : {}),
  };
}, "InfisicalApp");
