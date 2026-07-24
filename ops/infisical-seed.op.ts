/**
 * Seed Op — populate a fresh Infisical deployment with its first admin org,
 * via Infisical's own bootstrap API (never the database directly, same
 * guardrail as loomster's `loom-seed`). Idempotent and additive, so it runs
 * on the local executor with no gate.
 *
 *   INFISICAL_SEED_ADMIN_PASSWORD=... chant run infisical-seed
 */

import { Op, phase, shell } from "@intentius/chant-lexicon-temporal";
import { namingParamsFromEnv } from "../src/lib/params-env";
import { opRefs } from "./lib/refs";
import { bootstrapScript } from "./lib/seed";

const naming = namingParamsFromEnv();
const refs = opRefs(naming);
const baseUrl = process.env.INFISICAL_API_BASE_URL ?? `http://${refs.appDeploymentName}.${refs.namespace}.svc.cluster.local`;
const adminEmail = process.env.INFISICAL_SEED_ADMIN_EMAIL ?? "admin@example.com";
const organizationName = process.env.INFISICAL_SEED_ORG_NAME ?? naming.project;

export default Op({
  name: "infisical-seed",
  overview: `Bootstrap the first admin org for the Infisical deployment (env=${naming.env}, instance=${naming.instance}). Idempotent, ungated, local executor.`,
  taskQueue: "infisical-lifecycle",
  searchAttributes: { Env: naming.env },
  phases: [phase("Bootstrap", [shell(bootstrapScript({ baseUrl, adminEmail, organizationName }), { profile: "fastIdempotent" })])],
});
