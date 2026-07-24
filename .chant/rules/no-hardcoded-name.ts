/**
 * INF001: no-hardcoded-name
 *
 * Flags a string-literal value on `metadata.name` inside an Infisical
 * composite or component file. Every Kubernetes resource name must come
 * from the shared naming helper (`infisicalNaming(...).name(...)`,
 * `src/lib/naming.ts`) so it carries the project/env/instance segments that
 * keep deployments collision-free within a shared namespace.
 *
 * Scope: only `metadata: { name: <literal> }` — a plain `name` property
 * anywhere else (a container name, a volume name, an env var name, a port
 * name) is not a resource identity and is left alone, unlike a naive
 * "flag every `name:` key" rule would. Only scans `*.component.ts` files and
 * files under `src/composites/` or `src/components/` — the naming helper's
 * own source/tests, docs, and unrelated project files are not composites
 * and are left alone.
 *
 * Triggers on: new Deployment({ metadata: { name: "my-app" } })
 * OK: new Deployment({ metadata: { name: naming.name("app") } })
 * OK: new Deployment({ metadata: { name: someVariable } })
 * OK: new Container({ name: "app" }) — not nested under `metadata`
 */

import * as ts from "typescript";
import type { LintRule, LintContext, LintDiagnostic } from "@intentius/chant";

function isComposeFile(filePath: string): boolean {
  return filePath.endsWith(".component.ts") || /\/(src\/)?composites\//.test(filePath) || /\/(src\/)?components\//.test(filePath);
}

function propertyKeyName(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
  return undefined;
}

/** A plain string literal or a template literal with no `${...}` substitutions. */
function isStaticStringLiteral(node: ts.Expression): boolean {
  return ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
}

/** True when `node` (a `name` PropertyAssignment's initializer) sits directly inside a `metadata: { ... }` object literal. */
function isMetadataNameAssignment(node: ts.PropertyAssignment): boolean {
  const owningObject = node.parent;
  if (!ts.isObjectLiteralExpression(owningObject)) return false;

  const metadataAssignment = owningObject.parent;
  if (!ts.isPropertyAssignment(metadataAssignment)) return false;

  return propertyKeyName(metadataAssignment.name) === "metadata";
}

function checkNode(node: ts.Node, context: LintContext, diagnostics: LintDiagnostic[]): void {
  if (ts.isPropertyAssignment(node)) {
    const key = propertyKeyName(node.name);
    if (key === "name" && isStaticStringLiteral(node.initializer) && isMetadataNameAssignment(node)) {
      const { line, character } = context.sourceFile.getLineAndCharacterOfPosition(
        node.initializer.getStart(context.sourceFile),
      );

      diagnostics.push({
        file: context.filePath,
        line: line + 1,
        column: character + 1,
        ruleId: "INF001",
        severity: "warning",
        message:
          "Hardcoded resource name on 'metadata.name' — derive it from the shared naming helper (infisicalNaming(...).name(...)) instead of a literal, so it carries the project/env/instance segments.",
      });
    }
  }

  ts.forEachChild(node, (child) => checkNode(child, context, diagnostics));
}

export const noHardcodedNameRule: LintRule = {
  id: "INF001",
  severity: "warning",
  category: "correctness",
  description: "Infisical composites must derive metadata.name from the shared naming helper, not a literal",
  helpUri: "https://github.com/INTENTIUS/loomster/blob/main/docs/naming.md",
  check(context: LintContext): LintDiagnostic[] {
    if (!isComposeFile(context.filePath)) return [];
    const diagnostics: LintDiagnostic[] = [];
    checkNode(context.sourceFile, context, diagnostics);
    return diagnostics;
  },
};
