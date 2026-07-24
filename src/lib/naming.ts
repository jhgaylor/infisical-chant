/**
 * Infisical naming + labeling helper.
 *
 * The shared parameter source every Infisical composite conforms to. One
 * function derives both the physical Kubernetes resource names and the
 * standard label set — no second copy of the naming logic, no hardcoded
 * names anywhere in a composite (enforced by `.chant/rules/no-hardcoded-name.ts`,
 * INF001).
 *
 * Naming key (segment order, fixed): `{project}-{env}-{instance}-{component}-{resource}`.
 * The `instance` segment (tenant/boundary) is what keeps N Infisical
 * instances collision-free in one namespace or across many (mirrors the same
 * dimension loomster uses for N Loom instances in one AWS account).
 *
 * Usage:
 * ```ts
 * import { infisicalNaming } from "../lib/naming";
 *
 * const naming = infisicalNaming(
 *   { project: "infisical", env: "prod", instance: "a", tier: "production", owner: "platform" },
 *   "infisical-db",
 * );
 *
 * naming.name("primary");   // "infisical-prod-a-infisical-db-primary"
 * naming.namespace();       // "infisical-prod-a"
 * naming.labels();          // { "app.kubernetes.io/part-of": "infisical", "infisical-chant.io/component": "infisical-db", ... }
 * ```
 *
 * See `../../docs/naming.md` for the full convention and the Kubernetes
 * naming rules this helper satisfies.
 */

import { createHash } from "node:crypto";

/** Infisical's three deployment tiers — three is the ceiling, mirroring loomster's dial. */
export type Tier = "light" | "production" | "production-ha";

export interface InfisicalNamingParams {
  /** Project segment, e.g. "infisical". Identifies the deployment family. */
  project: string;
  /** Environment segment, e.g. "dev", "staging", "prod". */
  env: string;
  /**
   * Instance/tenant/boundary segment — orthogonal to `tier`. Mandatory: this
   * is the dimension that keeps N Infisical instances collision-free sharing
   * one cluster.
   */
  instance: string;
  /** Tier profile. Carried through to `labels()`; does not affect naming. */
  tier: Tier;
  /** Cost/ownership label — the team/individual accountable for this deployment. */
  owner: string;
}

/**
 * Kubernetes name-shape constraints this helper knows how to satisfy.
 * `"default"` is a DNS-1123 subdomain (<=253 chars) — correct for most
 * resources (Deployment, StatefulSet, Secret, ConfigMap, Job, Ingress, ...).
 * `"dnsLabel"` is the tighter DNS-1035 label (<=63 chars, must start with a
 * lowercase letter) that Service names and Namespace names require.
 */
export type ServiceKind = "default" | "dnsLabel";

export interface NameOptions {
  /** Which name-shape constraint to apply. Default: `"default"`. */
  service?: ServiceKind;
}

export interface InfisicalNaming {
  /** Derive the physical name for one resource within this component. */
  name(resource: string, opts?: NameOptions): string;
  /** The namespace this deployment's resources live in: `{project}-{env}-{instance}`. */
  namespace(): string;
  /** Derive the standard label set, merging in any extra labels. */
  labels(extra?: Record<string, string>): Record<string, string>;
}

interface ServiceLimit {
  maxLength: number;
  startAlpha?: boolean;
}

const HASH_LEN = 6;

/**
 * DNS-1123 subdomain (253 chars) vs. DNS-1035 label (63 chars, alpha start) —
 * see https://kubernetes.io/docs/concepts/overview/working-with-objects/names/.
 */
const SERVICE_LIMITS: Record<ServiceKind, ServiceLimit> = {
  default: { maxLength: 253 },
  dnsLabel: { maxLength: 63, startAlpha: true },
};

function shortHash(input: string, len = HASH_LEN): string {
  return createHash("sha1").update(input).digest("hex").slice(0, len);
}

/** Lowercase, replace anything outside `[a-z0-9-]` with `-`, collapse/trim hyphens. */
function sanitize(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Truncate to `maxLength`, replacing the overflow tail with a short hash of
 * the full (pre-truncation) string — so two different inputs that happen to
 * share a long common prefix still land on distinct truncated names.
 */
function truncateWithHash(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  const hash = shortHash(value);
  const keep = Math.max(maxLength - hash.length - 1, 1);
  return `${value.slice(0, keep)}-${hash}`.slice(0, maxLength);
}

/**
 * The namespace every component of one Infisical deployment shares:
 * `{project}-{env}-{instance}` — independent of any single component, so a
 * deployable stack's `params.ts` can compute it without constructing a fake
 * per-component naming helper first.
 */
export function namespaceFor(params: InfisicalNamingParams): string {
  const raw = [params.project, params.env, params.instance].map(sanitize).filter(Boolean).join("-");
  return raw.length > 63 ? truncateWithHash(raw, 63) : raw;
}

/**
 * Build the naming + labeling helper for one component within an Infisical
 * deployment. Call once per component (composites call this at the top of
 * the file) and use the returned `name()`/`labels()` for every resource it
 * declares.
 */
export function infisicalNaming(params: InfisicalNamingParams, component: string): InfisicalNaming {
  const sanitizedComponent = sanitize(component);
  const base = [params.project, params.env, params.instance, sanitizedComponent]
    .map(sanitize)
    .filter(Boolean)
    .join("-");

  return {
    name(resource: string, opts?: NameOptions): string {
      const limits = SERVICE_LIMITS[opts?.service ?? "default"];

      let value = sanitize(`${base}-${resource}`);

      if (limits.startAlpha && !/^[a-z]/.test(value)) {
        value = `x${value}`;
      }

      if (value.length > limits.maxLength) {
        value = truncateWithHash(value, limits.maxLength);
      }

      return value;
    },

    namespace(): string {
      return namespaceFor(params);
    },

    labels(extra?: Record<string, string>): Record<string, string> {
      return {
        "app.kubernetes.io/part-of": sanitize(params.project),
        "app.kubernetes.io/managed-by": "chant",
        "infisical-chant.io/component": sanitizedComponent,
        "infisical-chant.io/tier": params.tier,
        "infisical-chant.io/env": sanitize(params.env),
        "infisical-chant.io/owner": sanitize(params.owner),
        "infisical-chant.io/instance": sanitize(params.instance),
        ...extra,
      };
    },
  };
}
