/**
 * infisical-migrate composite.
 *
 * A one-shot Job that runs Infisical's database migrations before
 * `infisical-app` rolls out — the same "migrate, then deploy" ceremony
 * loomster's backend/frontend `build → publish → apply → verify` phases
 * follow, scoped down to what a stateless migration job needs.
 *
 * Hand-composed from the generated `BatchJob` (Job) resource rather than the
 * k8s lexicon's own `BatchJob` composite: that composite's `env` prop is
 * literal `{name,value}` pairs only, with no `valueFrom.secretKeyRef` seam —
 * the same gap `../infisical-db.ts`'s docstring explains, and the reason
 * `DB_CONNECTION_URI` here is imported by name, not re-exported from
 * `@intentius/chant-lexicon-k8s` (which exports the *composite* under that
 * identifier, not the raw resource — see `../../docs/naming.md`).
 */

import { Composite } from "@intentius/chant";
import { BatchJob as K8sJob } from "@intentius/chant-lexicon-k8s/generated/index";
import { infisicalNaming, type InfisicalNamingParams } from "../lib/naming";
import type { SecretKeyRef } from "./infisical-db";

export interface InfisicalMigrateProps {
  naming: InfisicalNamingParams;
  namespace: string;
  /** Default: "infisical/infisical:latest-postgres" — should match `infisical-app`'s image. */
  image?: string;
  /** Migration entrypoint. Default: `["npm", "run", "migration:latest"]`. Override via `INFISICAL_MIGRATION_COMMAND` at the deployable-stack level (comma-separated argv), matching loomster's `LOOM_MIGRATION_COMMAND` convention. */
  command?: string[];
  dbConnectionSecretRef: SecretKeyRef;
  /** Default: 3. */
  backoffLimit?: number;
  /** Default: 300 (5 minutes) — how long a finished Job lingers before GC. */
  ttlSecondsAfterFinished?: number;
}

export interface InfisicalMigrateResult {
  job: InstanceType<typeof K8sJob>;
}

/** Wrapped in `Composite()` so the returned value is a real `CompositeInstance` chant's discovery step recognizes — see `../composites/infisical-db.ts`'s `InfisicalDb` docstring for why. */
export const InfisicalMigrate = Composite<InfisicalMigrateProps>((props) => {
  const naming = infisicalNaming(props.naming, "infisical-migrate");
  const namespace = props.namespace;
  const labels = naming.labels({ "app.kubernetes.io/name": naming.name("migrate", { service: "dnsLabel" }) });
  const image = props.image ?? "infisical/infisical:latest-postgres";
  const command = props.command ?? ["npm", "run", "migration:latest"];

  const container: Record<string, unknown> = {
    name: "migrate",
    image,
    imagePullPolicy: "IfNotPresent",
    securityContext: { runAsNonRoot: true, allowPrivilegeEscalation: false, capabilities: { drop: ["ALL"] } },
    command,
    env: [{ name: "DB_CONNECTION_URI", valueFrom: { secretKeyRef: { name: props.dbConnectionSecretRef.name, key: props.dbConnectionSecretRef.key } } }],
    resources: {
      requests: { cpu: "100m", memory: "128Mi" },
      limits: { cpu: "500m", memory: "512Mi" },
    },
  };

  const jobName = naming.name("migrate");
  const backoffLimit = props.backoffLimit ?? 3;
  const ttlSecondsAfterFinished = props.ttlSecondsAfterFinished ?? 300;

  const job = new K8sJob({
    metadata: { name: jobName, namespace, labels },
    spec: {
      backoffLimit,
      ttlSecondsAfterFinished,
      template: {
        metadata: { labels },
        spec: { restartPolicy: "OnFailure", containers: [container] },
      },
    },
  });

  return { job };
}, "InfisicalMigrate");
