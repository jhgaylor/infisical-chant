/**
 * The deployable `infisical-app` stack — Infisical's own container
 * (backend API + built frontend), a Service, and (when
 * `INFISICAL_APP_INGRESS_HOST` is set) an Ingress. Depends on
 * `infisical-db`/`infisical-redis` (their connection Secrets) and
 * `infisical-migrate` having already run once against a fresh database.
 */

import { InfisicalApp } from "../composites/infisical-app";
import * as params from "./params";

if (!params.siteUrl) {
  throw new Error("infisical-app: INFISICAL_SITE_URL is required");
}

export const app = InfisicalApp({
  naming: params.namingParams,
  namespace: params.namespace,
  siteUrl: params.siteUrl,
  telemetryEnabled: params.telemetryEnabled,
  secrets: params.buildSecrets(),
  dbConnectionSecretRef: params.dbConnectionSecretRef,
  redisConnectionSecretRef: params.redisConnectionSecretRef,
  ...(params.image ? { image: params.image } : {}),
  ...(params.replicas ? { replicas: params.replicas } : {}),
  ...(params.buildIngress() ? { ingress: params.buildIngress() } : {}),
});
