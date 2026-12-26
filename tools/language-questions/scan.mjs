/**
 * Finds every place in src/ where the code asks which language it is dealing with: a comparison with a language's
 * code, a case for one, a list of codes, a table with a row for each of some languages, a folder of files named by
 * language, a style for one language, or a pattern that asks which alphabet a text is written in.
 *
 * It reads the code's syntax tree, so comments don't count. What it can't tell is what the place wants to know:
 * that is written by hand in questions.json (see build.mjs).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from '@babel/parser';

/** The languages HiLight offers (src/app/languages.ts), in its order. */
export const LANGUAGES = ['en', 'es', 'fr', 'de', 'it', 'pt', 'ko', 'ja', 'zh', 'ar', 'ru', 'uk', 'hi', 'th', 'vi', 'tr', 'id', 'pl', 'nl', 'sv', 'nb', 'da', 'fi'];
/** Languages the code also names, because a book can be in one, or as another code for one HiLight offers. */
const OTHERS = ['no', 'nn', 'ca', 'lb', 'la', 'fa', 'he', 'ur', 'yi', 'ps', 'ckb', 'dv', 'lo', 'km', 'my', 'bg', 'sr', 'el', 'az'];
const CODES = new Set([...LANGUAGES, ...OTHERS]);

const isCode = (text) => typeof text === 'string' && (CODES.has(text) || /^zh-(?:hans|hant|tw|cn|hk)$/iu.test(text));
const codeIn = (node) => (node?.type === 'StringLiteral' && isCode(node.value) ? node.value : null);
/** A regular expression that tests a language tag: /^(ja|zh)/. */
const codesInPattern = (pattern) => {
  const inner = /^\^\(?(?:\?:)?([a-z|]+)\)?(?:\$|\\b|-|\(|$)/u.exec(pattern)?.[1]?.split('|') ?? [];
  return inner.length > 0 && inner.every(isCode) ? inner : [];
};

/** An alphabet named in a pattern: \p{Script=Thai}. */
const ALPHABET = /\\p\{Script(?:_Extensions)?=(\w+)\}/gu;
const alphabetsIn = (pattern) => [...new Set([...pattern.matchAll(ALPHABET)].map((match) => match[1]))];

/** What a syntax node asks, as { kind, codes }, or null when it asks nothing about a language. */
function asked(node, source) {
  switch (node.type) {
    case 'BinaryExpression': {
      const code = /^[!=]==?$/u.test(node.operator) ? (codeIn(node.left) ?? codeIn(node.right)) : null;
      return code && { kind: 'comparison', codes: [code] };
    }
    case 'SwitchCase': {
      const code = codeIn(node.test);
      return code && { kind: 'comparison', codes: [code] };
    }
    case 'ArrayExpression': {
      const codes = node.elements.map(codeIn);
      return codes.length > 0 && codes.every(Boolean) ? { kind: 'list', codes } : null;
    }
    case 'ObjectExpression': {
      // { ko: …, ja: …, ...MORE }: a table filled up from another one is still a table.
      const rows = node.properties.filter((p) => p.type !== 'SpreadElement');
      const keys = rows.filter((p) => !p.computed).map((p) => p.key.name ?? p.key.value);
      return keys.length > 0 && keys.length === rows.length && keys.every(isCode) ? { kind: 'table', codes: keys } : null;
    }
    case 'NewExpression': {
      // new Map([['ko', …], ['zh', …]])
      const pairs = node.callee.name === 'Map' && node.arguments[0]?.type === 'ArrayExpression' ? node.arguments[0].elements : [];
      const codes = pairs.map((pair) => codeIn(pair?.elements?.[0]));
      return codes.length > 0 && codes.every(Boolean) ? { kind: 'table', codes } : null;
    }
    case 'RegExpLiteral': {
      const codes = codesInPattern(node.pattern);
      if (codes.length > 0) return { kind: 'comparison', codes };
      const alphabets = alphabetsIn(node.pattern);
      return alphabets.length > 0 ? { kind: 'alphabet', codes: [], alphabets } : null;
    }
    case 'StringLiteral': {
      const alphabets = alphabetsIn(node.value);
      return alphabets.length > 0 ? { kind: 'alphabet', codes: [], alphabets } : null;
    }
    case 'ObjectProperty': {
      // One row of a table written as a list: { language: 'fi', title: … }.
      const name = node.key.name ?? node.key.value;
      const code = name === 'language' || name === 'code' ? codeIn(node.value) : null;
      return code && { kind: 'table', codes: [code] };
    }
    case 'CallExpression': {
      const callee = source.slice(node.callee.start, node.callee.end);
      if (callee === 'import.meta.glob') {
        const folder = node.arguments[0]?.value ?? '';
        return folder.startsWith('./') ? { kind: 'folder', codes: [], folder } : null;
      }
      const code = node.arguments.map(codeIn).find(Boolean);
      return code ? { kind: callee.endsWith('.startsWith') ? 'comparison' : 'named', codes: [code] } : null;
    }
    default:
      return null;
  }
}

const SKIPPED_KEYS = new Set(['loc', 'leadingComments', 'trailingComments', 'innerComments', 'extra']);

function placesInCode(file, source) {
  const places = [];
  const lines = source.split('\n');
  const visit = (node, owner) => {
    if (Array.isArray(node)) return node.forEach((child) => visit(child, owner));
    if (!node || typeof node.type !== 'string') return undefined;
    // The outermost named thing, which stays the same when lines move.
    const name = owner ?? (['VariableDeclarator', 'FunctionDeclaration', 'ClassDeclaration'].includes(node.type) ? node.id?.name : undefined);
    const found = asked(node, source);
    if (found) places.push({ file, owner: name ?? '(file)', line: node.loc.start.line, ...found, text: lines[node.loc.start.line - 1].trim() });
    for (const [key, child] of Object.entries(node)) if (!SKIPPED_KEYS.has(key) && child && typeof child === 'object') visit(child, name);
    return undefined;
  };
  visit(parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] }).program);
  return places;
}

function placesInStyles(file, source) {
  const bare = source.replace(/\/\*[\s\S]*?\*\//gu, (comment) => comment.replace(/[^\n]/gu, ' '));
  return bare.split('\n').flatMap((text, i) => {
    const codes = [...text.matchAll(/:lang\(([a-z]{2,3})/giu)].map((match) => match[1].toLowerCase());
    return codes.length > 0 ? [{ file, owner: 'styles', line: i + 1, kind: 'style', codes: [...new Set(codes)], text: text.trim() }] : [];
  });
}

function filesUnder(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)]));
}

/** The descriptions of the languages, which answer questions and ask none. */
const DESCRIPTIONS = join('languages', '/');

/** Every place under `root`/src that asks about a language, in order of file and line. */
export function scan(root) {
  return filesUnder(join(root, 'src')).sort().flatMap((path) => {
    const file = relative(join(root, 'src'), path);
    if (file.startsWith(DESCRIPTIONS)) return [];
    if (/\.tsx?$/u.test(file)) return placesInCode(file, readFileSync(path, 'utf8'));
    return file.endsWith('.css') ? placesInStyles(file, readFileSync(path, 'utf8')) : [];
  });
}

/** The name a place is known by in questions.json: its file and the function, table or list it is in. */
export const placeId = ({ file, owner }) => `${file}#${owner}`;
