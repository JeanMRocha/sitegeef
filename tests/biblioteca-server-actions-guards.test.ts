import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const actionsRoot = path.join(process.cwd(), 'app', 'admin', 'biblioteca');
const guards = new Set([
  'requireAdministrator',
  'requireModuleAccess',
  'requirePermission',
  'checkModuleAccess',
  'checkPermission',
]);

function findActionFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return findActionFiles(entryPath);
    return entry.name === 'actions.ts' ? [entryPath] : [];
  });
}

function collectCallNames(node: ts.Node, names = new Set<string>()) {
  if (ts.isCallExpression(node)) {
    const expression = node.expression;
    if (ts.isIdentifier(expression)) names.add(expression.text);
  }
  ts.forEachChild(node, (child) => {
    collectCallNames(child, names);
  });
  return names;
}

const delegatedGuards = new Map([
  ['visitas/actions.ts:submitBibliotecaVisita', 'registrarVisitaBiblioteca'],
]);

describe('guardas das Server Actions da Biblioteca', () => {
  const files = findActionFiles(actionsRoot);

  expect(files.length).toBeGreaterThan(0);

  for (const file of files) {
    const sourceText = readFileSync(file, 'utf8');
    const source = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const relativeFile = path.relative(actionsRoot, file).replaceAll(path.sep, '/');

    for (const statement of source.statements) {
      if (!ts.isFunctionDeclaration(statement) || !statement.name || !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
      const actionName = statement.name.text;
      const calls = collectCallNames(statement);
      const delegatedGuard = delegatedGuards.get(`${relativeFile}:${actionName}`);
      const hasGuard = [...guards].some((guard) => calls.has(guard));
      const delegatesToGuardedAction = delegatedGuard ? calls.has(delegatedGuard) : false;

      it(`${relativeFile}:${actionName} exige autorização no servidor`, () => {
        expect(hasGuard || delegatesToGuardedAction).toBe(true);
      });
    }
  }
});
