import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

function bindings(name) {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return [name.text];
  if (!ts.isObjectBindingPattern(name) && !ts.isArrayBindingPattern(name)) return [];
  return name.elements.flatMap((entry) => (ts.isBindingElement(entry) ? bindings(entry.name) : []));
}

function documented(node) {
  return node.jsDoc?.some((block) => ts.getTextOfJSDocComment(block.comment)?.trim());
}

// Require prose at the defining declaration. A barrel or local alias must
// neither duplicate an obligation nor hide an undocumented implementation.
export function inspectFile(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const declarations = new Map();
  const published = new Set();
  for (const statement of source.statements) {
    if (ts.isExportDeclaration(statement)) {
      if (!statement.moduleSpecifier && statement.exportClause && ts.isNamedExports(statement.exportClause))
        for (const entry of statement.exportClause.elements)
          published.add((entry.propertyName ?? entry.name).text);
      continue;
    }
    const assignment = ts.isExportAssignment(statement);
    if (assignment && ts.isIdentifier(statement.expression)) {
      published.add(statement.expression.text);
      continue;
    }
    if (ts.isImportDeclaration(statement)) continue;
    const direct = assignment || statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    const entries = ts.isVariableStatement(statement) ? statement.declarationList.declarations : [statement];
    for (const entry of entries) {
      const names = entry.name ? bindings(entry.name) : direct ? ['default'] : [];
      for (const name of names) {
        if (direct) published.add(name);
        const api = declarations.get(name) ?? { node: entry, prose: false };
        // One comment can cover a group of constants or a function's overloads.
        api.prose ||= documented(statement) || documented(entry);
        declarations.set(name, api);
      }
    }
  }
  const missing = [];
  let count = 0;
  for (const name of published) {
    const api = declarations.get(name);
    if (!api) continue; // Imported symbol forwarded by a local export list.
    count++;
    if (api.prose) continue;
    const { line } = source.getLineAndCharacterOfPosition(api.node.getStart(source));
    missing.push(file + ':' + (line + 1) + ' → describe the public contract of ' + name + ' in JSDoc.');
  }
  return { count, missing };
}

export function inspectApi(root) {
  const files = globSync(['packages/**/*.{ts,tsx,mts,cts}', 'apps/server/**/*.{ts,tsx,mts,cts}'], {
    cwd: root,
    exclude: ['**/node_modules/**', '**/dist/**', '**/*.d.{ts,mts,cts}'],
  });
  const missing = [];
  let count = 0;
  for (const file of files.sort()) {
    const result = inspectFile(file, readFileSync(join(root, file), 'utf8'));
    count += result.count;
    missing.push(...result.missing);
  }
  if (!count) missing.push('No package or server API declarations found.');
  return { count, missing };
}
