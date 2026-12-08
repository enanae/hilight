// Lists every piece of text a reader can see in the app and on the site pages,
// so the wording check can read it: JSX text, user-facing attributes
// (aria-label, title, placeholder, alt) and string or template literals that
// read like words rather than code.
//
// Usage: node tools/wording/extract.mjs --ts <path to typescript@5> [--out file.jsonl] [files...]
// The repository's own TypeScript 7 has no JavaScript API, so pass a
// typescript@5 install, e.g. `npm i --prefix /tmp/ts5 typescript@5` then
// `--ts /tmp/ts5/node_modules/typescript/lib/typescript.js`.
// With no files given, it reads all of src/ (tests left out) and tools/site-pages/.

import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const READER_ATTRIBUTES = new Set(['aria-label', 'title', 'placeholder', 'alt', 'aria-description', 'aria-roledescription', 'label', 'ariaLabel']);
const MAX_READER_TEXT = 600;
const SOURCE_EXTENSIONS = /\.(tsx?|mjs)$/;
const TEST_FILE = /\.(test|spec)\.|\/tests?\//;

function parseArguments(argv) {
  const options = { ts: null, out: null, files: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--ts') options.ts = argv[++i];
    else if (argv[i] === '--out') options.out = argv[++i];
    else options.files.push(argv[i]);
  }
  if (!options.ts) throw new Error('Pass --ts <path to typescript@5 lib/typescript.js>');
  return options;
}

function listSourceFiles(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return listSourceFiles(path);
    return SOURCE_EXTENSIONS.test(path) && !TEST_FILE.test(path) ? [path] : [];
  });
}

function looksLikeWords(text) {
  const trimmed = text.trim();
  if (trimmed.length < 2) return false;
  if (!/[A-Za-z]{2}/.test(trimmed)) return false;
  if (/^[a-z0-9_.\-/:#?=&%]+$/.test(trimmed)) return false;      // ids, classes, paths, keys
  if (/^[a-z][a-zA-Z0-9]*$/.test(trimmed)) return false;          // camelCase identifiers
  if (/^(https?:|data:|\.|\/|#|--)/.test(trimmed)) return false;   // urls, selectors, css vars
  if (/[{};]\s*$/.test(trimmed) && /[:{]/.test(trimmed)) return false; // css or code
  if (/^[\w-]+(\s+[\w-]+)*$/.test(trimmed) && !/[A-Z]/.test(trimmed) && !/\s/.test(trimmed)) return false;
  return true;
}

function templateText(ts, node) {
  if (ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return [node.head.text, ...node.templateSpans.map((span) => '{…}' + span.literal.text)].join('');
}

function extractFromFile(ts, path) {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true,
    path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const record = (node, kind, text) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!looksLikeWords(clean) || clean.length > MAX_READER_TEXT) return; // longer is word data, not interface text
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    found.push({ file: relative(process.cwd(), path), line: line + 1, kind, text: clean });
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isJsxText(node)) record(node, 'jsx-text', node.text);
    else if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) {
      const name = node.name.getText(source);
      if (READER_ATTRIBUTES.has(name)) record(node, `attr:${name}`, node.initializer.text);
      return;
    } else if (ts.isStringLiteral(node) && !isCodeContext(ts, node)) record(node, 'string', node.text);
    else if ((ts.isTemplateExpression(node) || ts.isNoSubstitutionTemplateLiteral(node)) && !isCodeContext(ts, node)) {
      record(node, 'template', templateText(ts, node));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

// Strings used as keys, selectors, class names, event names or comparisons are code, not reader text.
function isCodeContext(ts, node) {
  const parent = node.parent;
  if (!parent) return false;
  if (ts.isElementAccessExpression(parent) || ts.isLiteralTypeNode(parent)) return true;
  if (ts.isPropertyAssignment(parent) && parent.name === node) return true;
  if (ts.isBinaryExpression(parent) && /=/.test(parent.operatorToken.getText())) return true;
  if (ts.isCaseClause(parent)) return true;
  if (ts.isJsxAttribute(parent)) return true;
  if (ts.isCallExpression(parent)) {
    const callee = parent.expression.getText();
    if (/(querySelector|getElementById|addEventListener|removeEventListener|classList\.\w+|getItem|setItem|removeItem|createElement|setAttribute|getAttribute|matchMedia|postMessage|import|require|fetch|startsWith|endsWith|includes|split|replace|test|match|console\.\w+|Error)$/.test(callee)) return true;
  }
  if (ts.isNewExpression(parent) && /Error$/.test(parent.expression.getText())) return true;
  return false;
}

const options = parseArguments(process.argv.slice(2));
const ts = createRequire(import.meta.url)(options.ts);
const files = options.files.length > 0 ? options.files : [...listSourceFiles('src'), ...listSourceFiles('tools/site-pages')];
const lines = files.flatMap((file) => extractFromFile(ts, file)).map((entry) => JSON.stringify(entry));
const output = lines.join('\n') + '\n';
if (options.out) writeFileSync(options.out, output); else process.stdout.write(output);
console.error(`${lines.length} strings from ${files.length} files`);
