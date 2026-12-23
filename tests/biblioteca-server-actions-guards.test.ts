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

function findTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return findTypeScriptFiles(entryPath);
    return /\.tsx?$/.test(entry.name) ? [entryPath] : [];
  });
}

function findFilesNamed(directory: string, name: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return findFilesNamed(entryPath, name);
    return entry.name === name ? [entryPath] : [];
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

function isServerAction(node: ts.Node): node is ts.FunctionLikeDeclaration & { body: ts.Block } {
  if (!(ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) || !node.body || !ts.isBlock(node.body)) return false;
  const firstStatement = node.body.statements[0];
  return Boolean(firstStatement && ts.isExpressionStatement(firstStatement)
    && ts.isStringLiteral(firstStatement.expression) && firstStatement.expression.text === 'use server');
}

const delegatedGuards = new Map([
  ['visitas/actions.ts:submitBibliotecaVisita', 'registrarVisitaBiblioteca'],
]);
const delegatedRoutes = new Map([
  ['catalogo/exportar-marcxml/route.ts:GET', 'exportMarcCatalog'],
]);

describe('guardas das Server Actions da Biblioteca', () => {
  const files = findActionFiles(actionsRoot);
  const guardedActionNames = new Set<string>();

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

      if (hasGuard || delegatesToGuardedAction) guardedActionNames.add(actionName);

      it(`${relativeFile}:${actionName} exige autorização no servidor`, () => {
        expect(hasGuard || delegatesToGuardedAction).toBe(true);
      });
    }
  }

  const exportActionFile = path.join(actionsRoot, 'associados', 'export-actions.ts');
  const exportActionSource = ts.createSourceFile(exportActionFile, readFileSync(exportActionFile, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  for (const statement of exportActionSource.statements) {
    if (!ts.isFunctionDeclaration(statement) || !statement.name || !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if ([...guards].some((guard) => collectCallNames(statement).has(guard))) guardedActionNames.add(statement.name.text);
  }

  for (const file of findTypeScriptFiles(actionsRoot).filter((candidate) => candidate.endsWith('.tsx'))) {
    const sourceText = readFileSync(file, 'utf8');
    const source = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const relativeFile = path.relative(actionsRoot, file).replaceAll(path.sep, '/');

    function registerInlineActions(node: ts.Node) {
      if (isServerAction(node)) {
        const calls = collectCallNames(node);
        const delegatesToGuardedAction = [...guardedActionNames].some((actionName) => calls.has(actionName));
        const position = source.getLineAndCharacterOfPosition(node.getStart(source));

        it(`${relativeFile}:${position.line + 1} delega a uma Server Action protegida`, () => {
          expect(delegatesToGuardedAction).toBe(true);
        });
      }
      ts.forEachChild(node, (child) => {
        registerInlineActions(child);
      });
    }

    registerInlineActions(source);
  }

  for (const file of findFilesNamed(path.join(process.cwd(), 'app', 'api', 'admin', 'biblioteca'), 'route.ts')) {
    const sourceText = readFileSync(file, 'utf8');
    const source = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const relativeFile = path.relative(path.join(process.cwd(), 'app', 'api', 'admin', 'biblioteca'), file).replaceAll(path.sep, '/');

    for (const statement of source.statements) {
      if (!ts.isFunctionDeclaration(statement) || !statement.name || !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(statement.name.text)
        || !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
      const calls = collectCallNames(statement);
      const directlyGuarded = [...guards].some((guard) => calls.has(guard));
      const delegatesToGuardedAction = [...guardedActionNames].some((actionName) => calls.has(actionName));
      const delegatedRoute = delegatedRoutes.get(`${relativeFile}:${statement.name.text}`);
      const delegatesToGuardedRoute = delegatedRoute ? calls.has(delegatedRoute) : false;

      it(`API admin ${relativeFile}:${statement.name.text} verifica RBAC`, () => {
        expect(directlyGuarded || delegatesToGuardedAction || delegatesToGuardedRoute).toBe(true);
      });
    }
  }
});
