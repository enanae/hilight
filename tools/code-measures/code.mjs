/**
 * The measures of HiLight's code: how long its longest functions are, how many files lie loose in src/app, and how
 * many files ask which language they are dealing with.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '@babel/parser';

export const LONG_FUNCTION = 300;

const isFunction = (node) => /^(?:FunctionDeclaration|FunctionExpression|ArrowFunctionExpression|ObjectMethod|ClassMethod|ClassPrivateMethod)$/u.test(node.type);

/** Every function in `source` with its name and its length in lines, functions inside other functions too. */
export function functionLengths(source) {
  const found = [];
  const visit = (node, nameAround) => {
    if (Array.isArray(node)) return node.forEach((child) => visit(child, nameAround));
    if (!node || typeof node.type !== 'string') return undefined;
    const name = node.id?.name ?? node.key?.name ?? nameAround;
    if (isFunction(node)) found.push({ name: name ?? '(no name)', lines: node.loc.end.line - node.loc.start.line + 1 });
    for (const [key, child] of Object.entries(node)) if (key !== 'loc' && child && typeof child === 'object') visit(child, name);
    return undefined;
  };
  visit(parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] }).program);
  return found;
}

const codeFilesUnder = (folder) => readdirSync(folder, { recursive: true }).filter((name) => /\.tsx?$/u.test(name)).map((name) => join(folder, name));

/** As counted for docs/language-questions.md. That command also fails when the page is behind the code, and still counts. */
function filesAskingWhichLanguage(root) {
  const { stdout } = spawnSync(process.execPath, [join(root, 'tools/language-questions/build.mjs'), '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(stdout).files.length;
}

/** The measures of the code under `root`. */
export function measureCode(root) {
  const functions = codeFilesUnder(join(root, 'src')).flatMap((path) => functionLengths(readFileSync(path, 'utf8')));
  return {
    longFunctions: functions.filter(({ lines }) => lines > LONG_FUNCTION).length,
    longestFunction: functions.reduce((longest, one) => (one.lines > longest.lines ? one : longest)),
    looseFiles: readdirSync(join(root, 'src/app'), { withFileTypes: true }).filter((entry) => /\.tsx?$/u.test(entry.name)).length,
    languageFiles: filesAskingWhichLanguage(root),
  };
}
