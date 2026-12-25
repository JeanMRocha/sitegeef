import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import ts from 'typescript';

describe('server-rendered admin forms', () => {
  it('requires inline form handlers to be explicit server actions', () => {
    const violations: string[] = [];
    for (const path of fs.readdirSync('app/admin', { recursive: true }).map(String).filter(p => p.endsWith('.tsx'))) {
      const src = ts.createSourceFile(path, fs.readFileSync('app/admin/'+path,'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const directive = (node: ts.Node, text: string) => ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression) && node.expression.text === text;
      if (src.statements.some(st => directive(st,'use client'))) continue;
      function visit(node: ts.Node) {
        if (ts.isJsxAttribute(node) && ['action','formAction'].includes(node.name.getText(src)) && node.initializer && ts.isJsxExpression(node.initializer)) {
          const expr=node.initializer.expression;
          if (expr && ts.isArrowFunction(expr) && (!ts.isBlock(expr.body)||!expr.body.statements.some(st=>directive(st,'use server')))) violations.push(path+': '+expr.getText(src));
        }
        ts.forEachChild(node, visit);
      }
      visit(src);
    }
    expect(violations).toEqual([]);
  });
  it('keeps redirects and explicit failure checks in communications', () => {
    for (const p of ['nova-publicacao','[id]']) {
      const code=fs.readFileSync('app/admin/comunicacao/'+p+'/page.tsx','utf8');
      expect(code).toContain('unstable_rethrow(error)');
      expect(code).toMatch(p==='[id]'? /if \(!result.success\)/ : /if \(!publicacao\)/);
    }
  });
});
