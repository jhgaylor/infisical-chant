/**
 * Concrete parameter source for the deployable `infisical-app` stack.
 * `INFISICAL_APP_SECRETS_MODE` selects the BYO-secret-management seam
 * (`../composites/infisical-app.ts`'s `AppSecretsSeam`): `generate` (default,
 * reads `ENCRYPTION_KEY`/`AUTH_SECRET` from the environment) or
 * `reference-existing` (points at an operator-managed Secret — recommended
 * for `production`/`production-ha`, see that composite's docstring).
 *
 * `infisical-db`/`infisical-redis`'s connection Secrets are resolved the
 * same deterministic way `infisical-migrate/params.ts` does — see
 * `../composites/infisical-db.ts`'s docstring on
 * `infisicalDbConnectionSecretRef`.
 */

import { namingParamsFromEnv } from "../lib/params-env";
import { namespaceFor } from "../lib/naming";
import { infisicalDbConnectionSecretRef } from "../composites/infisical-db";
import { infisicalRedisConnectionSecretRef } from "../composites/infisical-redis";
import type { AppSecretsSeam, InfisicalAppIngress } from "../composites/infisical-app";
import * as dbParams from "../infisical-db/params";
import * as redisParams from "../infisical-redis/params";

export const namingParams = namingParamsFromEnv();
export const namespace = namespaceFor(namingParams);

export const dbConnectionSecretRef = infisicalDbConnectionSecretRef(namingParams, dbParams.connectionSeam());
export const redisConnectionSecretRef = infisicalRedisConnectionSecretRef(namingParams, redisParams.connectionSeam());

/** Public URL Infisical is served at. Required, no default. */
export const siteUrl = process.env.INFISICAL_SITE_URL;
export const telemetryEnabled = process.env.INFISICAL_TELEMETRY_ENABLED === "true";
export const image = process.env.INFISICAL_APP_IMAGE;
export const replicas = process.env.INFISICAL_APP_REPLICAS ? Number(process.env.INFISICAL_APP_REPLICAS) : undefined;

export type SecretsMode = "generate" | "reference-existing";
const VALID_SECRETS_MODES: readonly SecretsMode[] = ["generate", "reference-existing"];

function secretsModeFromEnv(): SecretsMode {
  const raw = process.env.INFISICAL_APP_SECRETS_MODE ?? "generate";
  if (!(VALID_SECRETS_MODES as readonly string[]).includes(raw)) {
    throw new Error(`infisical-app: INFISICAL_APP_SECRETS_MODE must be one of ${VALID_SECRETS_MODES.join(", ")}, got "${raw}"`);
  }
  return raw as SecretsMode;
}

const secretsMode = secretsModeFromEnv();

/** `mode: "generate"` inputs — required, no default: never hardcode. Not safely rotatable in place once real secrets exist (see the composite's docstring). */
export const encryptionKey = process.env.ENCRYPTION_KEY;
export const authSecret = process.env.AUTH_SECRET;

/** `mode: "reference-existing"` inputs — an operator-managed Secret (External Secrets Operator, Sealed Secrets, SOPS, ...). */
export const existingSecretName = process.env.INFISICAL_APP_EXISTING_SECRET_NAME;
export const existingEncryptionKeyKey = process.env.INFISICAL_APP_EXISTING_ENCRYPTION_KEY_KEY;
export const existingAuthSecretKey = process.env.INFISICAL_APP_EXISTING_AUTH_SECRET_KEY;

export function buildSecrets(): AppSecretsSeam {
  if (secretsMode === "reference-existing") {
    if (!existingSecretName) {
      throw new Error("infisical-app: INFISICAL_APP_SECRETS_MODE=reference-existing requires INFISICAL_APP_EXISTING_SECRET_NAME");
    }
    return {
      mode: "reference-existing",
      existingSecretName,
      ...(existingEncryptionKeyKey ? { encryptionKeyKey: existingEncryptionKeyKey } : {}),
      ...(existingAuthSecretKey ? { authSecretKey: existingAuthSecretKey } : {}),
    };
  }

  if (!encryptionKey || !authSecret) {
    throw new Error("infisical-app: ENCRYPTION_KEY and AUTH_SECRET are required when INFISICAL_APP_SECRETS_MODE=generate (default)");
  }

  return { mode: "generate", encryptionKey, authSecret };
}

/** Omit `INFISICAL_APP_INGRESS_HOST` to run ClusterIP-only (BYO ingress — see the composite's docstring). */
export const ingressHost = process.env.INFISICAL_APP_INGRESS_HOST;
export const ingressTlsSecretName = process.env.INFISICAL_APP_INGRESS_TLS_SECRET;
export const ingressClassName = process.env.INFISICAL_APP_INGRESS_CLASS_NAME;
export const ingressClusterIssuer = process.env.INFISICAL_APP_INGRESS_CLUSTER_ISSUER;

export function buildIngress(): InfisicalAppIngress | undefined {
  if (!ingressHost) return undefined;
  return {
    host: ingressHost,
    ...(ingressTlsSecretName ? { tlsSecretName: ingressTlsSecretName } : {}),
    ...(ingressClassName ? { ingressClassName } : {}),
    ...(ingressClusterIssuer ? { clusterIssuer: ingressClusterIssuer } : {}),
  };
}
