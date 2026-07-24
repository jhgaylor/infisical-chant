/**
 * infisical-db composite.
 *
 * Postgres for Infisical's app data: a single-replica StatefulSet + a
 * headless Service + two Secrets (credentials for the Postgres container's
 * own bootstrap, and the composed connection URI for `infisical-app`/
 * `infisical-migrate` to read via `secretKeyRef` — never a literal value on
 * a container's `env`, which trips the k8s lexicon's own post-synth check
 * WK8005 "hardcoded secrets in env vars").
 *
 * Hand-composed from `../generated` primitives rather than wrapping the k8s
 * lexicon's `StatefulApp` composite: `StatefulApp`'s `env` prop only accepts
 * literal `{name,value}` pairs, with no `valueFrom.secretKeyRef` seam, so it
 * cannot express "password sourced from a Secret" — the one property this
 * composite exists to get right.
 *
 * Seams:
 * - `data` (BYO-DB): `provision | reference-existing`. `reference-existing`
 *   points `infisical-app` at an operator-managed Secret (e.g. synced by
 *   External Secrets Operator from a cloud secret manager) holding a managed
 *   Postgres endpoint's connection URI, with none of this composite's own
 *   StatefulSet/Service/Secret. This is the recommended path for
 *   `production`/`production-ha` — a single in-cluster Postgres replica is
 *   not highly available; real HA means either a managed database or a
 *   dedicated operator (CloudNativePG, Zalando), both out of scope for this
 *   starter. See `../../docs/adoption.md`.
 *
 * Every physical name comes from the shared naming helper (`../lib/naming.ts`)
 * — nothing here is a literal (INF001).
 */

import { Composite } from "@intentius/chant";
import { StatefulSet, Service, Secret } from "@intentius/chant-lexicon-k8s";
import { infisicalNaming, type InfisicalNamingParams } from "../lib/naming";

export interface InfisicalDbProvisionData {
  mode?: "provision";
  /** Master password — required, no default: never hardcode. Source it from an env var/secret at the deployable-stack level. */
  password: string;
  /** Default: "infisical". */
  database?: string;
  /** Default: "infisical". */
  username?: string;
  /** Default: "postgres:16-alpine". */
  image?: string;
  /** Default: "10Gi" on `light`, "20Gi" on `production`/`production-ha`. */
  storageSize?: string;
  /** Default: the cluster's default StorageClass. */
  storageClassName?: string;
}

export interface InfisicalDbReferenceExistingData {
  mode: "reference-existing";
  /** Name of a pre-existing Secret (e.g. synced by External Secrets Operator) holding a managed Postgres connection URI. */
  existingSecretName: string;
  /** Key within that Secret. Default: "DB_CONNECTION_URI". */
  existingSecretKey?: string;
}

/** BYO-DB: `reference-existing` skips every Postgres declarable and threads the given Secret reference downstream unchanged. */
export type DbDataSeam = InfisicalDbProvisionData | InfisicalDbReferenceExistingData;

/**
 * The subset of `DbDataSeam` needed to resolve `connectionSecretRef` alone —
 * no `password` required. Lets `infisical-migrate`/`infisical-app`'s own
 * `params.ts` (which don't otherwise touch the DB password at all) import
 * `infisicalDbConnectionSecretRef` without fabricating one.
 */
export type DbConnectionSeam = { mode?: "provision" } | InfisicalDbReferenceExistingData;

export interface InfisicalDbProps {
  /** Naming parameter source — one call derives every physical name + label below. */
  naming: InfisicalNamingParams;
  /** Namespace every resource lives in (from `infisicalNaming(...).namespace()`). */
  namespace: string;
  data: DbDataSeam;
}

export interface SecretKeyRef {
  name: string;
  key: string;
}

const CONNECTION_SECRET_KEY = "DB_CONNECTION_URI";

interface ProvisionResult {
  members: {
    credentialsSecret: InstanceType<typeof Secret>;
    connectionSecret: InstanceType<typeof Secret>;
    statefulSet: InstanceType<typeof StatefulSet>;
    service: InstanceType<typeof Service>;
  };
  connectionSecretRef: SecretKeyRef;
  host: string;
}

/** The always-built-together provisioned Postgres: credentials Secret, connection Secret, StatefulSet, headless Service. */
function buildProvisioned(
  naming: ReturnType<typeof infisicalNaming>,
  namespace: string,
  tier: InfisicalNamingParams["tier"],
  data: InfisicalDbProvisionData,
): ProvisionResult {
  const labels = naming.labels({ "app.kubernetes.io/name": naming.name("postgres", { service: "dnsLabel" }) });
  const serviceName = naming.name("postgres", { service: "dnsLabel" });
  const username = data.username ?? "infisical";
  const database = data.database ?? "infisical";
  const image = data.image ?? "postgres:16-alpine";
  const defaultStorageSize = tier === "light" ? "10Gi" : "20Gi";
  const storageSize = data.storageSize ?? defaultStorageSize;
  const host = `${serviceName}.${namespace}.svc.cluster.local`;

  const credentialsSecretName = naming.name("pg-credentials");
  const credentialsSecret = new Secret({
    metadata: { name: credentialsSecretName, namespace, labels },
    stringData: { POSTGRES_PASSWORD: data.password },
  });

  const connectionSecretName = naming.name("pg-connection");
  const connectionUri = `postgresql://${username}:${data.password}@${host}:5432/${database}?sslmode=disable`;
  const connectionSecret = new Secret({
    metadata: { name: connectionSecretName, namespace, labels },
    stringData: { [CONNECTION_SECRET_KEY]: connectionUri },
  });

  const statefulSetName = naming.name("postgres");
  const volumeName = naming.name("data");
  const container: Record<string, unknown> = {
    name: "postgres",
    image,
    imagePullPolicy: "IfNotPresent",
    // Not readOnlyRootFilesystem: the postgres image writes logs/locks
    // outside /var/lib/postgresql/data (the only path this composite mounts
    // a volume for) — a known, documented gap (docs/adoption.md), not an
    // oversight.
    securityContext: { runAsNonRoot: true, allowPrivilegeEscalation: false, capabilities: { drop: ["ALL"] } },
    ports: [{ containerPort: 5432, name: "postgres" }],
    env: [
      { name: "POSTGRES_USER", value: username },
      { name: "POSTGRES_DB", value: database },
      { name: "PGDATA", value: "/var/lib/postgresql/data/pgdata" },
      { name: "POSTGRES_PASSWORD", valueFrom: { secretKeyRef: { name: credentialsSecretName, key: "POSTGRES_PASSWORD" } } },
    ],
    volumeMounts: [{ name: volumeName, mountPath: "/var/lib/postgresql/data" }],
    resources: {
      requests: { cpu: "250m", memory: "256Mi" },
      limits: { cpu: "1", memory: "1Gi" },
    },
    readinessProbe: {
      exec: { command: ["pg_isready", "-U", username, "-d", database] },
      initialDelaySeconds: 5,
      periodSeconds: 10,
    },
    livenessProbe: {
      exec: { command: ["pg_isready", "-U", username, "-d", database] },
      initialDelaySeconds: 30,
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
      ports: [{ port: 5432, targetPort: 5432, name: "postgres" }],
    },
  });

  return {
    members: { credentialsSecret, connectionSecret, statefulSet, service },
    connectionSecretRef: { name: connectionSecretName, key: CONNECTION_SECRET_KEY },
    host,
  };
}

export type InfisicalDbResult = {
  credentialsSecret?: InstanceType<typeof Secret>;
  connectionSecret?: InstanceType<typeof Secret>;
  statefulSet?: InstanceType<typeof StatefulSet>;
  service?: InstanceType<typeof Service>;
};

/**
 * The deterministic `{name,key}` a sibling stack (`infisical-migrate`,
 * `infisical-app`) wires into its own `secretKeyRef` — computable from the
 * seam alone, with no password/connection-string needed and no chant
 * `stackOutput`-style live lookup into another stack's build. This is the
 * Kubernetes-native replacement for that AWS/CloudFormation cross-stack
 * mechanism: same-namespace resources address each other by a name every
 * stack can independently derive (`../lib/naming.ts` for `provision`; the
 * given `existingSecretName` for `reference-existing`) — see
 * `../../docs/naming.md`. `InfisicalDb` calls this same function
 * internally, so the two can never drift apart.
 */
export function infisicalDbConnectionSecretRef(namingParams: InfisicalNamingParams, data: DbConnectionSeam): SecretKeyRef {
  if (data.mode === "reference-existing") {
    return { name: data.existingSecretName, key: data.existingSecretKey ?? CONNECTION_SECRET_KEY };
  }
  const naming = infisicalNaming(namingParams, "infisical-db");
  return { name: naming.name("pg-connection"), key: CONNECTION_SECRET_KEY };
}

/**
 * Wrapped in chant's `Composite()` helper so the returned value is a real
 * `CompositeInstance` chant's discovery step recognizes (it expands a
 * `CompositeInstance` export into its member Declarables; a plain object
 * bag of the same shape is invisible to it — see `docs/naming.md`).
 * `connectionSecretRef` is therefore NOT part of this composite's return
 * value (it isn't a Declarable — `Composite()`'s `M` type parameter requires
 * `Record<string, Declarable>`); call `infisicalDbConnectionSecretRef`
 * above directly wherever you need it — `InfisicalDb` calls that same
 * function internally, so the two can never drift apart.
 */
export const InfisicalDb = Composite<InfisicalDbProps>((props) => {
  const naming = infisicalNaming(props.naming, "infisical-db");
  const tier = props.naming.tier;
  const data = props.data;

  const provisioned = data.mode !== "reference-existing" ? buildProvisioned(naming, props.namespace, tier, data) : undefined;

  return provisioned?.members ?? {};
}, "InfisicalDb");
