/**
 * Finds everything in src/ that HiLight keeps track of: the values kept in memory that screens follow (signals), and
 * what is kept on the device (localStorage keys, databases, caches). For each: where it is kept, which files change
 * it and which read it. It reads the code's syntax tree, so comments don't count. Which question each one answers
 * for a reader is written by hand in questions.mjs.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '@babel/parser';

const KEY = /^hilight(?:-[a-z0-9]+)+-?$/u;

function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const [key, child] of Object.entries(node)) {
    if (key === 'loc') continue;
    for (const one of Array.isArray(child) ? child : [child]) if (one && typeof one === 'object') walk(one, visit);
  }
}

/** The name of a signal whose value `node` is: x for x.value. */
const valueOf = (node) => (node?.type === 'MemberExpression' && !node.computed && node.property.name === 'value' && node.object.type === 'Identifier' ? node.object.name : null);

/** Calls that keep a setting on the device give a signal too; they are functions of the app whose name ends in Signal or Setting. */
const makesSignal = (init) => init?.type === 'CallExpression' && init.callee.type === 'Identifier' && /^signal$|(?:Signal|Setting)$/u.test(init.callee.name);

/** What one file declares, imports, changes, reads and names on the device. */
function readFile(file, source) {
  const tree = parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] });
  const found = { file, declares: [], imports: new Set(), changes: new Set(), names: new Set(), keys: new Set() };
  for (const statement of tree.program.body) {
    const declaration = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (declaration?.type !== 'VariableDeclaration') continue;
    for (const { id, init } of declaration.declarations) if (makesSignal(init)) found.declares.push(id.name);
  }
  walk(tree.program, (node) => {
    if (node.type === 'ImportSpecifier') found.imports.add(node.imported.name ?? node.imported.value);
    else if (node.type === 'AssignmentExpression') found.changes.add(valueOf(node.left));
    else if (node.type === 'UpdateExpression') found.changes.add(valueOf(node.argument));
    else if (node.type === 'Identifier' || node.type === 'JSXIdentifier') found.names.add(node.name);
    else if (node.type === 'StringLiteral' && KEY.test(node.value)) found.keys.add(node.value);
    else if (node.type === 'TemplateElement') for (const [key] of node.value.raw.matchAll(/\bhilight(?:-[a-z0-9]+)+/gu)) found.keys.add(key);
  });
  return found;
}

/** Everything kept, as { id, kind: 'memory' | 'device', home, changes, reads }: files without "src/". */
export function scan(root) {
  const src = join(root, 'src');
  const files = readdirSync(src, { recursive: true }).filter((file) => /\.tsx?$/u.test(file)).sort().map((file) => readFile(file, readFileSync(join(src, file), 'utf8')));
  const signals = files.flatMap(({ file, declares }) =>
    declares.map((name) => {
      const knows = files.filter((other) => other.file === file || other.imports.has(name));
      return {
        id: `${file}#${name}`,
        kind: 'memory',
        home: file,
        changes: knows.filter((other) => other.changes.has(name)).map((other) => other.file),
        reads: knows.filter((other) => other.names.has(name)).map((other) => other.file),
      };
    }),
  );
  const keys = [...new Set(files.flatMap(({ keys: named }) => [...named]))].sort();
  const stored = keys.map((key) => {
    const naming = files.filter(({ keys: named }) => named.has(key)).map(({ file }) => file);
    return { id: key, kind: 'device', home: naming[0], changes: naming, reads: naming };
  });
  return [...signals, ...stored];
}
