import { describe, expect, it } from "vitest";
import { watchScript, WATCHED_MANIFESTS } from "./watch";

describe("watchScript", () => {
  it("rebuilds every component before diffing (a stale dist/ would misreport drift)", () => {
    expect(watchScript()).toContain("npx chant build src --components");
  });

  it("diffs every watched manifest", () => {
    const script = watchScript();
    for (const manifest of WATCHED_MANIFESTS) {
      expect(script).toContain(`kubectl diff -f "${manifest}"`);
    }
  });

  it("treats kubectl diff exit code 1 (drift found) as a report, not a failure", () => {
    expect(watchScript()).toContain('if [ "$CODE" -eq 1 ]; then DRIFTED=');
  });

  it("propagates a real kubectl diff error (exit code > 1)", () => {
    expect(watchScript()).toContain('if [ "$CODE" -gt 1 ]; then');
    expect(watchScript()).toContain('exit "$CODE"');
  });

  it("accepts a custom manifest list", () => {
    const script = watchScript(["dist/only-this.yaml"]);
    expect(script).toContain("dist/only-this.yaml");
    expect(script).not.toContain("dist/infisical-db.yaml");
  });
});
