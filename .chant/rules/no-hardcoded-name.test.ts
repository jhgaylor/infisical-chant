import * as ts from "typescript";
import { describe, expect, it } from "vitest";
import type { LintContext } from "@intentius/chant";
import { noHardcodedNameRule } from "./no-hardcoded-name";

function contextFor(filePath: string, source: string): LintContext {
  const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  return { sourceFile, entities: [], filePath };
}

describe("INF001 no-hardcoded-name", () => {
  it("flags a literal metadata.name in a composite file", () => {
    const context = contextFor(
      "/repo/src/composites/infisical-db.ts",
      `new Secret({ metadata: { name: "infisical-db-credentials" } });`,
    );
    const diagnostics = noHardcodedNameRule.check(context);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0].ruleId).toBe("INF001");
  });

  it("flags a literal metadata.name in a *.component.ts file even outside composites/components dirs", () => {
    const context = contextFor(
      "/repo/src/infisical-db.component.ts",
      `new Secret({ metadata: { name: "infisical-db-credentials" } });`,
    );
    expect(noHardcodedNameRule.check(context)).toHaveLength(1);
  });

  it("allows metadata.name derived from the naming helper", () => {
    const context = contextFor(
      "/repo/src/composites/infisical-db.ts",
      `new Secret({ metadata: { name: naming.name("credentials") } });`,
    );
    expect(noHardcodedNameRule.check(context)).toHaveLength(0);
  });

  it("allows metadata.name from a plain identifier", () => {
    const context = contextFor(
      "/repo/src/composites/infisical-db.ts",
      `new Secret({ metadata: { name: someVariable } });`,
    );
    expect(noHardcodedNameRule.check(context)).toHaveLength(0);
  });

  it("does not flag a 'name' property that isn't nested under metadata", () => {
    const context = contextFor(
      "/repo/src/composites/infisical-app.ts",
      `const container = { name: "infisical", image: "infisical/infisical:latest" };`,
    );
    expect(noHardcodedNameRule.check(context)).toHaveLength(0);
  });

  it("does not flag env var name/value literals", () => {
    const context = contextFor(
      "/repo/src/composites/infisical-app.ts",
      `const env = [{ name: "SITE_URL", value: "https://example.com" }];`,
    );
    expect(noHardcodedNameRule.check(context)).toHaveLength(0);
  });

  it("is a no-op outside composite/component scope", () => {
    const context = contextFor(
      "/repo/src/lib/naming.ts",
      `new Secret({ metadata: { name: "literal" } });`,
    );
    expect(noHardcodedNameRule.check(context)).toHaveLength(0);
  });

  it("flags every hardcoded metadata.name in a file with multiple resources", () => {
    const context = contextFor(
      "/repo/src/composites/infisical-app.ts",
      `
      new Deployment({ metadata: { name: "infisical-app" } });
      new Service({ metadata: { name: "infisical-app" } });
      `,
    );
    expect(noHardcodedNameRule.check(context)).toHaveLength(2);
  });
});
