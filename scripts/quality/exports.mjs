import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import baseline from './exports.json' with { type: 'json' };

// Resolve imports to declarations, even through renamed exports and barrels.
// A forwarding module alone is not evidence that the game consumes a symbol.
export function unusedExports(root) {
  const config = ts.readConfigFile(resolve(root, 'tsconfig.json'), ts.sys.readFile);
  if (config.error) throw Error(config.error.messageText);
  const { fileNames, options } = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  const program = ts.createProgram(fileNames, { ...options, noResolve: true, noLib: true, types: [] });
  const checker = program.getTypeChecker();
  const candidates = new Map(),
    used = new Set();
  function consume(symbol) {
    if (symbol) used.add(symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
  }
  function visit(node) {
    if (ts.isImportSpecifier(node) || (ts.isImportClause(node) && node.name)) {
      consume(checker.getSymbolAtLocation(node.name));
    } else if (
      ts.isNamespaceImport(node) ||
      (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword)
    ) {
      // Namespace objects can be handed to arbitrary code. Be conservative.
      const specifier = ts.isNamespaceImport(node) ? node.parent.parent.moduleSpecifier : node.arguments[0];
      const symbol = checker.getSymbolAtLocation(specifier);
      if (symbol) checker.getExportsOfModule(symbol).forEach(consume);
    } else if (ts.isImportTypeNode(node) && node.qualifier)
      consume(checker.getSymbolAtLocation(node.qualifier));
    ts.forEachChild(node, visit);
  }
  for (const source of program.getSourceFiles()) {
    if (source.isDeclarationFile) continue;
    const file = relative(root, source.fileName).split(sep).join('/');
    const module = checker.getSymbolAtLocation(source);
    if (module && /^(apps|packages)\//.test(file) && !file.endsWith('.config.ts')) {
      for (const symbol of checker.getExportsOfModule(module)) {
        if (
          symbol.flags & ts.SymbolFlags.Alias ||
          !symbol.declarations?.some((d) => d.getSourceFile() === source)
        )
          continue;
        candidates.set(symbol, file + '#' + symbol.name);
      }
    }
    visit(source);
  }
  return [...candidates]
    .filter(([symbol]) => !used.has(symbol))
    .map(([, name]) => name)
    .sort();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const unused = unusedExports(process.cwd());
  const added = unused.filter((name) => !baseline.includes(name));
  console.log('Unused exports:', unused.length, 'including', added.length, 'new.');
  for (const name of added) console.error(name);
  if (added.length) process.exitCode = 1;
}
