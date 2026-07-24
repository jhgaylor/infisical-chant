/**
 * Re-exports the project's chant.config.ts. `chant build <dir>` resolves
 * config from exactly `<dir>` (no walk-up to the project root) — unlike
 * loomster's AWS composites, nothing in this stack's own files imports
 * `@intentius/chant-lexicon-k8s` directly (there's no per-stack Parameter/
 * Output the way CloudFormation needs; see docs/naming.md), so the fallback
 * import-detection chant would otherwise use has nothing to find. This
 * makes `chant build src/infisical-namespace --lexicon k8s` resolve the same
 * `lexicons`/`ownership` config the root build does, with one source of
 * truth (the root file), not a second copy.
 */
export { default } from "../../chant.config";
