import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// Keep the data and rule packages usable in either process. Neither the browser
// nor its shared prediction code may reach simulation authority or persistence.
const dependencies = {
  content: [],
  contracts: [],
  progression: ['content'],
  sim: ['content'],
  db: ['content', 'progression'],
  server: ['content', 'contracts', 'progression', 'sim', 'db', 'revision'],
  client: ['content', 'contracts', 'progression', 'render'],
  render: ['content', 'progression'],
  revision: [],
};
const typeDependencies = {
  contracts: ['progression', 'sim'],
  db: ['sim'],
  sim: ['progression'],
  progression: ['sim'],
  client: ['sim'],
  render: ['sim'],
};
const browserImports = new Set([
  '@colyseus/sdk',
  '@msgpack/msgpack',
  '@preact/signals',
  '@simplewebauthn/browser',
  'lucide-preact',
  'preact',
  'qrcode',
]);
const external = {
  client: browserImports,
  render: new Set([
    '@babylonjs/lite',
    '@gltf-transform/core',
    '@gltf-transform/extensions',
    'ktx-parse',
    'meshoptimizer',
  ]),
  content: new Set(),
  contracts: new Set(),
  sim: new Set(['@dimforge/rapier3d-compat', 'zod']),
  progression: new Set(),
};
const sources = /\.[cm]?[jt]sx?$/;
const omit = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.git',
  '.artifacts',
  '.data',
  'test-results',
  'playwright-report',
]);
const roots = new Set(['apps', 'packages', 'scripts', 'infra', 'tests']);
const slash = (path) => path.split(sep).join('/');
const withoutExtension = (file) => file.replace(sources, '');
const packageName = (name) =>
  name
    .split('/')
    .slice(0, name.startsWith('@') ? 2 : 1)
    .join('/');

function layer(file) {
  const [base, name, section] = file.split('/');
  if (file === 'apps/client/vite.config.ts') return 'tools';
  if (file === 'scripts/revision.ts') return 'revision';
  if (base === 'apps' && name === 'client' && section === 'render') return 'render';
  if (base === 'apps' && (name === 'client' || name === 'server')) return name;
  if (base === 'packages' && ['contracts', 'sim', 'content', 'db', 'progression'].includes(name)) return name;
  if (base === 'tests') return 'tests';
  if (['infra', 'scripts'].includes(base) || !name) return 'tools';
  return 'unassigned';
}

function localAllowed(from, to, typeOnly) {
  const owner = layer(from),
    target = layer(to);
  if (target === 'unassigned') return false;
  if (owner === 'tools' || owner === 'tests') return true;
  const destination = withoutExtension(to);
  // Only the two reward consumers may load the pure economy configuration.
  // Keep the module itself independent of profile code and simulation authority.
  if (withoutExtension(from) === 'packages/progression/economy' && !typeOnly) return target === 'content';
  if (
    /^packages\/sim\/(arena|rewards)$/.test(withoutExtension(from)) &&
    destination === 'packages/progression/economy'
  )
    return true;
  if (owner === 'client' && target === 'sim' && /^packages\/sim\/(build|move)$/.test(destination))
    return true;
  // A new helper imported by the predictor must not pull the server into the client transitively.
  if (/^packages\/sim\/(build|move)$/.test(withoutExtension(from)) && target === 'sim' && !typeOnly)
    return /^packages\/sim\/(build|move)$/.test(destination);
  if (owner === target || dependencies[owner]?.includes(target)) return true;
  return (
    typeOnly && typeDependencies[owner]?.includes(target) && destination === 'packages/' + target + '/types'
  );
}

function externalAllowed(from, name) {
  const owner = layer(from);
  if (!(owner in external)) return true;
  if (isBuiltin(name) || name.startsWith('node:')) return false;
  if (owner === 'client' && /^@fontsource(?:-variable)?\/.+\.css$/.test(name)) return true;
  if (/^packages\/sim\/(build|move)$/.test(withoutExtension(from))) return false;
  return external[owner].has(packageName(name));
}

function* sourceFiles(root, dir = '') {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const file = slash(join(dir, entry.name));
    if (entry.isDirectory() && !omit.has(entry.name) && (dir || roots.has(entry.name)))
      yield* sourceFiles(root, file);
    if (entry.isFile() && sources.test(file)) yield file;
  }
}

// Parse declarations and expressions, including a lazy import embedded deep in a function.
// An empty import or re-export still evaluates its module and can introduce a runtime cycle.
function imports(source) {
  const result = [];
  const namedTypes = (names) => Boolean(names?.elements?.length) && names.elements.every((e) => e.isTypeOnly);
  function visit(node) {
    let literal,
      typeOnly = false;
    if (ts.isImportDeclaration(node)) {
      literal = node.moduleSpecifier;
      const clause = node.importClause;
      typeOnly = !!clause?.isTypeOnly || (!clause?.name && namedTypes(clause?.namedBindings));
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      literal = node.moduleSpecifier;
      typeOnly = node.isTypeOnly || namedTypes(node.exportClause);
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      literal = node.moduleReference.expression;
      typeOnly = node.isTypeOnly;
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      literal = node.argument.literal;
      typeOnly = true;
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    ) {
      literal = node.arguments[0] ?? node;
    }
    if (literal) {
      const { line, character } = source.getLineAndCharacterOfPosition(literal.getStart(source));
      result.push({
        name: ts.isStringLiteralLike(literal) ? literal.text : null,
        typeOnly,
        location: source.fileName + ':' + (line + 1) + ':' + (character + 1),
      });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return result;
}

function resolver(root) {
  const config = join(root, 'tsconfig.json');
  const options = existsSync(config)
    ? (ts.readConfigFile(config, ts.sys.readFile).config?.compilerOptions ?? {})
    : {};
  const compiler = {
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowJs: true,
    resolveJsonModule: true,
    ...ts.convertCompilerOptionsFromJson(options, root).options,
  };
  const cache = ts.createModuleResolutionCache(root, (name) => name, compiler);
  const workspaces = new Map();
  for (const dir of ['apps', 'packages', 'scripts']) {
    if (!existsSync(join(root, dir))) continue;
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (!entry.isDirectory() || omit.has(entry.name)) continue;
      const folder = join(root, dir, entry.name),
        manifest = join(folder, 'package.json');
      const name = existsSync(manifest)
        ? JSON.parse(readFileSync(manifest, 'utf8')).name
        : '@relic/' + entry.name;
      workspaces.set(name, folder);
    }
  }
  return (from, raw) => {
    const name = raw.split('?')[0];
    const pkg = packageName(name),
      local = workspaces.get(pkg);
    const spec = local ? local + name.slice(pkg.length) : name;
    const source = join(root, from);
    const resolved = ts.resolveModuleName(spec, source, compiler, ts.sys, cache).resolvedModule;
    if (resolved && !resolved.isExternalLibraryImport)
      return slash(relative(root, resolved.resolvedFileName));
    if (spec.startsWith('.') || isAbsolute(spec)) {
      const asset = resolve(dirname(source), spec);
      if (existsSync(asset) && /\.(css|webp|svg|png|woff2?|mp3|glb|ktx2|wasm)$/.test(asset))
        return slash(relative(root, asset));
      return null;
    }
    if (name.startsWith('@relic/') || name.startsWith('#')) return null;
    return undefined;
  };
}

function cycles(graph) {
  const errors = [],
    seen = new Set(),
    active = new Map(),
    stack = [];
  function walk(file) {
    seen.add(file);
    active.set(file, stack.length);
    stack.push(file);
    for (const { to, location } of graph.get(file) ?? []) {
      if (active.has(to)) {
        const chain = [...stack.slice(active.get(to)), to].join(' -> ');
        errors.push(location + ' runtime cycle: ' + chain);
      } else if (!seen.has(to)) walk(to);
    }
    active.delete(file);
    stack.pop();
  }
  for (const file of graph.keys()) if (!seen.has(file)) walk(file);
  return errors;
}

export function inspectArchitecture(root) {
  const graph = new Map(),
    errors = [],
    resolveImport = resolver(root);
  for (const file of sourceFiles(root)) {
    const source = ts.createSourceFile(
      file,
      readFileSync(join(root, file), 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const edges = [];
    graph.set(file, edges);
    if (layer(file) === 'unassigned') errors.push(file + ' has no architecture layer');
    for (const { name, typeOnly, location } of imports(source)) {
      if (name === null) {
        errors.push(location + ' expected a literal import path');
        continue;
      }
      const to = resolveImport(file, name);
      if (to === null) errors.push(location + ' cannot resolve local import ' + name);
      else if (to === undefined) {
        if (!externalAllowed(file, name))
          errors.push(location + ' ' + layer(file) + ' cannot import ' + name);
      } else {
        if (!localAllowed(file, to, typeOnly))
          errors.push(location + ' ' + layer(file) + ' cannot import ' + to + (typeOnly ? ' (type)' : ''));
        if (!typeOnly && sources.test(to)) edges.push({ to, location });
      }
    }
  }
  errors.push(...cycles(graph));
  return {
    files: graph.size,
    edges: [...graph.values()].reduce((sum, edges) => sum + edges.length, 0),
    errors,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { files, edges, errors } = inspectArchitecture(process.cwd());
  console.log('Checked ' + files + ' modules and ' + edges + ' runtime imports.');
  for (const error of errors) console.error(error);
  if (errors.length || !files) process.exitCode = 1;
}
