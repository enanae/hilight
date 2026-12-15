// @vitest-environment node
/**
 * Keeps functions in src from growing long. The giant functions shrank in December splits and grew back within days
 * (createReader 1,568 -> 1,676 lines, PracticeView 869 -> 975 between 11 and 14 Dec), because nothing stopped them.
 *
 * A function may have at most MAX_LINES lines. The ones longer than that on 14 Dec 2026 may not grow past their size
 * then. After splitting one, lower its limit here, or remove it once it fits under MAX_LINES.
 */
import { parse } from '@babel/parser';
import { describe, expect, it } from 'vitest';

const MAX_LINES = 300;

/** The functions longer than MAX_LINES on 14 Dec 2026, by "file name", and their length then. */
const LIMITS: Readonly<Record<string, number>> = {
  'src/reader/reader.ts createReader': 1621,
  'src/app/components/VocabPanel.tsx VocabPanel': 1085,
  'src/app/components/PracticeView.tsx PracticeView': 836,
  'src/app/components/DefinitionPopup.tsx DefinitionPopup': 764,
  'src/vocab/vocabulary.ts createVocabulary': 539,
  'src/reader/gestures.ts listenForWordGestures': 357,
  'src/phrases/forms.ts createFormStore': 301,
};

interface Measured {
  key: string;
  lines: number;
}

interface Node {
  type: string;
  loc?: { start: { line: number }; end: { line: number } };
  id?: { name?: string };
  key?: { name?: string };
  [field: string]: unknown;
}

const isFunction = (node: Node): boolean => /Function|ClassMethod|ObjectMethod/.test(node.type);

/** Every source file's text, by its path from the repository's root ("src/reader/reader.ts"). */
const SOURCES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(import.meta.glob<string>(['../../src/**/*.{ts,tsx}', '!../../src/**/*.d.ts'], { query: '?raw', import: 'default', eager: true })).map(
    ([path, text]) => [path.replace('../../', ''), text],
  ),
);

function childrenOf(node: Node): Node[] {
  return Object.entries(node)
    .filter(([field]) => field !== 'loc')
    .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
    .filter((value): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).type === 'string');
}

/** Every function in the file with its length in lines, named by its declaration or the variable it is assigned to. */
function functionsIn([file, text]: [string, string]): Measured[] {
  const program = parse(text, { sourceType: 'module', plugins: ['typescript', 'jsx'] }).program as unknown as Node;
  const found: Measured[] = [];
  const visit = (node: Node, assignedTo: string | undefined): void => {
    let name = node.type === 'VariableDeclarator' ? ((node.id?.name as string | undefined) ?? assignedTo) : assignedTo;
    if (isFunction(node) && node.loc) {
      const own = node.id?.name ?? node.key?.name ?? name ?? '(anonymous)';
      found.push({ key: `${file} ${own}`, lines: node.loc.end.line - node.loc.start.line + 1 });
      name = undefined;
    }
    for (const child of childrenOf(node)) visit(child, name);
  };
  visit(program, undefined);
  return found;
}

describe('function length', () => {
  it('keeps every function in src within its line limit', { timeout: 60_000 }, () => {
    const tooLong = Object.entries(SOURCES)
      .flatMap(functionsIn)
      .filter(({ key, lines }) => lines > (LIMITS[key] ?? MAX_LINES))
      .map(({ key, lines }) => `${key}: ${lines} lines, limit ${LIMITS[key] ?? MAX_LINES}`);
    expect(tooLong, 'Split the function rather than raise its limit').toEqual([]);
  });
});
