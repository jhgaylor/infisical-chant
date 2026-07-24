/**
 * infisical-namespace composite.
 *
 * The foundational stack every other Infisical component deploys into —
 * mirrors the role loomster's `shared-foundation` plays, scoped to what a
 * Kubernetes namespace needs: the Namespace itself, a ResourceQuota +
 * LimitRange sized by tier, and a default-deny ingress NetworkPolicy (every
 * other component opens exactly the ports it needs — see
 * `../infisical-app/app.ts`'s Service, the only thing that needs a
 * cluster-external path in, via Ingress).
 *
 * A thin wrapper over the k8s lexicon's own `NamespaceEnv` composite — unlike
 * `./infisical-db.ts`/`./infisical-redis.ts`/`./infisical-app.ts`, nothing
 * here needs a secret-sourced env var, so the pre-built composite's surface
 * is a complete fit.
 */

import { NamespaceEnv, type NamespaceEnvResult } from "@intentius/chant-lexicon-k8s";
import { infisicalNaming, type InfisicalNamingParams, type Tier } from "../lib/naming";

export interface InfisicalNamespaceProps {
  naming: InfisicalNamingParams;
}

interface TierQuota {
  cpuQuota: string;
  memoryQuota: string;
  maxPods: number;
  defaultCpuRequest: string;
  defaultMemoryRequest: string;
  defaultCpuLimit: string;
  defaultMemoryLimit: string;
}

const TIER_QUOTAS: Record<Tier, TierQuota> = {
  light: { cpuQuota: "4", memoryQuota: "8Gi", maxPods: 20, defaultCpuRequest: "100m", defaultMemoryRequest: "128Mi", defaultCpuLimit: "500m", defaultMemoryLimit: "512Mi" },
  production: { cpuQuota: "8", memoryQuota: "16Gi", maxPods: 40, defaultCpuRequest: "100m", defaultMemoryRequest: "128Mi", defaultCpuLimit: "1", defaultMemoryLimit: "1Gi" },
  "production-ha": { cpuQuota: "16", memoryQuota: "32Gi", maxPods: 60, defaultCpuRequest: "100m", defaultMemoryRequest: "128Mi", defaultCpuLimit: "1", defaultMemoryLimit: "1Gi" },
};

export function infisicalNamespace(props: InfisicalNamespaceProps): NamespaceEnvResult {
  const naming = infisicalNaming(props.naming, "infisical-namespace");
  const tier = props.naming.tier;
  const quota = tier === "light" ? TIER_QUOTAS.light : tier === "production" ? TIER_QUOTAS.production : TIER_QUOTAS["production-ha"];

  // NamespaceEnv's published type only carries the generic CompositeMembers
  // bag (not its own documented NamespaceEnvResult) — see docs/naming.md's
  // note on consuming the k8s lexicon's pre-built composites.
  return NamespaceEnv({
    name: naming.namespace(),
    labels: naming.labels(),
    cpuQuota: quota.cpuQuota,
    memoryQuota: quota.memoryQuota,
    maxPods: quota.maxPods,
    defaultCpuRequest: quota.defaultCpuRequest,
    defaultMemoryRequest: quota.defaultMemoryRequest,
    defaultCpuLimit: quota.defaultCpuLimit,
    defaultMemoryLimit: quota.defaultMemoryLimit,
    defaultDenyIngress: true,
  }) as unknown as NamespaceEnvResult;
}
