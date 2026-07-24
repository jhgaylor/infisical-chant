/**
 * infisical-redis composite.
 *
 * Redis backs Infisical's BullMQ queues and caching layer: a single-replica
 * StatefulSet + a headless Service + two Secrets (the `requirepass` value for
 * Redis's own bootstrap, and the composed `REDIS_URL` for `infisical-app` to
 * read via `secretKeyRef`) — same shape and same reasoning as
 * `./infisical-db.ts` (see that file's docstring for why this is hand-composed
 * from `../generated` primitives rather than the k8s lexicon's `StatefulApp`).
 *
 * Seams:
 * - `data` (BYO-cache): `provision | reference-existing`. `reference-existing`
 *   points `infisical-app` at an operator-managed Secret holding a managed
 *   Redis endpoint's URL (e.g. Elasticache, Memorystore, Azure Cache) — the
 *   recommended path for `production`/`production-ha`, same reasoning as
 *   `infisical-db`'s BYO-DB seam.
 */

import { Composite } from "@intentius/chant";
import { StatefulSet, Service, Secret } from "@intentius/chant-lexicon-k8s";
import { infisicalNaming, type InfisicalNamingParams } from "../lib/naming";
import type { SecretKeyRef } from "./infisical-db";

export interface InfisicalRedisProvisionData {
  mode?: "provision";
  /** `requirepass` value — required, no default: never hardcode. Source it from an env var/secret at the deployable-stack level. */
  password: string;
  /** Default: "redis:7-alpine". */
  image?: string;
  /** Default: "2Gi". */
  storageSize?: string;
  /** Default: the cluster's default StorageClass. */
  storageClassName?: string;
}

export interface InfisicalRedisReferenceExistingData {
  mode: "reference-existing";
  /** Name of a pre-existing Secret (e.g. synced by External Secrets Operator) holding a managed Redis URL. */
  existingSecretName: string;
  /** Key within that Secret. Default: "REDIS_URL". */
  existingSecretKey?: string;
}

export type RedisDataSeam = InfisicalRedisProvisionData | InfisicalRedisReferenceExistingData;

/** The subset of `RedisDataSeam` needed to resolve `connectionSecretRef` alone — no `password` required. Same reasoning as `../composites/infisical-db.ts`'s `DbConnectionSeam`. */
export type RedisConnectionSeam = { mode?: "provision" } | InfisicalRedisReferenceExistingData;

export interface InfisicalRedisProps {
  naming: InfisicalNamingParams;
  namespace: string;
  data: RedisDataSeam;
}

const CONNECTION_SECRET_KEY = "REDIS_URL";

interface ProvisionResult {
  members: {
    credentialsSecret: InstanceType<typeof Secret>;
    connectionSecret: InstanceType<typeof Secret>;
    statefulSet: InstanceType<typeof StatefulSet>;
    service: InstanceType<typeof Service>;
  };
  connectionSecretRef: SecretKeyRef;
}

function buildProvisioned(
  naming: ReturnType<typeof infisicalNaming>,
  namespace: string,
  data: InfisicalRedisProvisionData,
): ProvisionResult {
  const serviceName = naming.name("redis", { service: "dnsLabel" });
  const labels = naming.labels({ "app.kubernetes.io/name": serviceName });
  const image = data.image ?? "redis:7-alpine";
  const storageSize = data.storageSize ?? "2Gi";
  const host = `${serviceName}.${namespace}.svc.cluster.local`;

  const credentialsSecretName = naming.name("redis-credentials");
  const credentialsSecret = new Secret({
    metadata: { name: credentialsSecretName, namespace, labels },
    stringData: { REDIS_PASSWORD: data.password },
  });

  const connectionSecretName = naming.name("redis-connection");
  const connectionUrl = `redis://:${data.password}@${host}:6379/0`;
  const connectionSecret = new Secret({
    metadata: { name: connectionSecretName, namespace, labels },
    stringData: { [CONNECTION_SECRET_KEY]: connectionUrl },
  });

  const statefulSetName = naming.name("redis");
  const volumeName = naming.name("data");
  const container: Record<string, unknown> = {
    name: "redis",
    image,
    imagePullPolicy: "IfNotPresent",
    // Not readOnlyRootFilesystem — same documented gap as infisical-db.ts's container.
    securityContext: { runAsNonRoot: true, allowPrivilegeEscalation: false, capabilities: { drop: ["ALL"] } },
    command: ["sh", "-c", 'redis-server --requirepass "$REDIS_PASSWORD" --appendonly yes'],
    ports: [{ containerPort: 6379, name: "redis" }],
    env: [{ name: "REDIS_PASSWORD", valueFrom: { secretKeyRef: { name: credentialsSecretName, key: "REDIS_PASSWORD" } } }],
    volumeMounts: [{ name: volumeName, mountPath: "/data" }],
    resources: {
      requests: { cpu: "100m", memory: "128Mi" },
      limits: { cpu: "500m", memory: "512Mi" },
    },
    readinessProbe: {
      exec: { command: ["sh", "-c", 'redis-cli -a "$REDIS_PASSWORD" ping'] },
      initialDelaySeconds: 5,
      periodSeconds: 10,
    },
    livenessProbe: {
      exec: { command: ["sh", "-c", 'redis-cli -a "$REDIS_PASSWORD" ping'] },
      initialDelaySeconds: 15,
      periodSeconds: 20,
    },
  };

  const storageClassExtra: Record<string, unknown> = data.storageClassName ? { storageClassName: data.storageClassName } : {};
  const volumeClaimSpec = Object.assign({ accessModes: ["ReadWriteOnce"], resources: { requests: { storage: storageSize } } }, storageClassExtra);
  const volumeClaimTemplates = [{ metadata: { name: volumeName }, spec: volumeClaimSpec }];

  const statefulSet = new StatefulSet({
    metadata: { name: statefulSetName, namespace, labels },
    spec: {
      serviceName,
      replicas: 1,
      selector: { matchLabels: labels },
      template: { metadata: { labels }, spec: { containers: [container] } },
      volumeClaimTemplates,
    },
  });

  const service = new Service({
    metadata: { name: serviceName, namespace, labels },
    spec: {
      clusterIP: "None",
      selector: labels,
      ports: [{ port: 6379, targetPort: 6379, name: "redis" }],
    },
  });

  return {
    members: { credentialsSecret, connectionSecret, statefulSet, service },
    connectionSecretRef: { name: connectionSecretName, key: CONNECTION_SECRET_KEY },
  };
}

export type InfisicalRedisResult = {
  credentialsSecret?: InstanceType<typeof Secret>;
  connectionSecret?: InstanceType<typeof Secret>;
  statefulSet?: InstanceType<typeof StatefulSet>;
  service?: InstanceType<typeof Service>;
};

/** The deterministic `{name,key}` a sibling stack wires into its own `secretKeyRef` — see `../composites/infisical-db.ts`'s `infisicalDbConnectionSecretRef`, the same pattern. */
export function infisicalRedisConnectionSecretRef(namingParams: InfisicalNamingParams, data: RedisConnectionSeam): SecretKeyRef {
  if (data.mode === "reference-existing") {
    return { name: data.existingSecretName, key: data.existingSecretKey ?? CONNECTION_SECRET_KEY };
  }
  const naming = infisicalNaming(namingParams, "infisical-redis");
  return { name: naming.name("redis-connection"), key: CONNECTION_SECRET_KEY };
}

/** Wrapped in `Composite()` — see `../composites/infisical-db.ts`'s `InfisicalDb` docstring for why. */
export const InfisicalRedis = Composite<InfisicalRedisProps>((props) => {
  const naming = infisicalNaming(props.naming, "infisical-redis");
  const data = props.data;

  const provisioned = data.mode !== "reference-existing" ? buildProvisioned(naming, props.namespace, data) : undefined;

  return provisioned?.members ?? {};
}, "InfisicalRedis");
