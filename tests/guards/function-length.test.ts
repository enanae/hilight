// @vitest-environment node
/**
 * Keeps functions in src from growing long. The giant functions shrank in December splits and grew back within days
 * (createReader 1,568 -> 1,676 lines, PracticeView 869 -> 975 between 11 and 14 Dec), because nothing stopped them.
 * With a limit of 300 lines the longest one was then cut in half, while the functions over 100 went from 61 to 72.
 *
 * Only lines with code count, and the limit is 150 (Ane, 27 Dec 2026). It was 100 lines with comments and empty lines
 * counted: functions were then divided to get under the number, into files that are used in one place, and a comment
 * could put a function over it.
 *
 * A function may have at most MAX_LINES lines. The ones longer than that on 27 Dec 2026 are listed in LONG_FUNCTIONS and
 * may not grow. The list only gets shorter: after dividing a function, lower its number there, or take it out once it
 * fits under MAX_LINES. Divide a function where it does several things, not only to get under the number.
 */
import { parse } from '@babel/parser';
import { describe, expect, it } from 'vitest';

const MAX_LINES = 150;

/** The functions longer than MAX_LINES on 27 Dec 2026, by "file name", with their length then. Add none. */
const LONG_FUNCTIONS: Readonly<Record<string, number>> = {
  'src/reader/reader.ts createReader': 366,
  'src/app/components/VocabPanel.tsx VocabPanel': 258,
  'src/phrases/forms.ts createFormStore': 226,
  'src/reader/vertical-pages.ts startVerticalPages': 226,
  'src/epub/epub.ts openEpub': 223,
  'src/app/components/use-sheet-drag.ts useSheetDrag': 222,
  'src/reader/section-marking.ts createSectionMarking': 221,
  'src/app/components/PhraseTranslation.tsx PhraseTranslation': 218,
  'src/reader/gestures.ts listenForWordGestures': 215,
  'src/notes/store.ts createNoteStore': 213,
  'src/downloads/file-store.ts createFileStore': 210,
  'src/app/components/PhraseSheet.tsx PhraseSheet': 186,
  'src/app/components/practice/SessionEnd.tsx SessionEnd': 166,
  'src/app/components/word-panel/LowLine.tsx PhraseLowLine': 174,
  'src/app/components/practice/StepCard.tsx WordCard': 153,
  'src/phrases/store.ts createPhraseStore': 168,
  'src/dictionary/fetch-ahead.ts createFetchAhead': 159,
  'src/app/components/sort/SortView.tsx SortScreens': 165,
  'src/app/components/TocPanel.tsx TocPanel': 154,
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

/** Where a piece of the text starts and ends; a comment has a type that says so. */
interface Token {
  type: unknown;
  loc: { start: { line: number }; end: { line: number } };
}

const isComment = ({ type }: Token): boolean => type === 'CommentLine' || type === 'CommentBlock';

/** For each line of the file, how many lines with code there are up to and including it. */
function codeLinesUpTo(tokens: readonly Token[], lineCount: number): number[] {
  const withCode = new Set<number>();
  for (const token of tokens) {
    if (isComment(token)) continue;
    for (let line = token.loc.start.line; line <= token.loc.end.line; line++) withCode.add(line);
  }
  const upTo = [0];
  for (let line = 1; line <= lineCount; line++) upTo.push(upTo[line - 1]! + (withCode.has(line) ? 1 : 0));
  return upTo;
}

/** Every function in the file with its length in lines of code, named by its declaration or the variable it is assigned to. */
function functionsIn([file, text]: [string, string]): Measured[] {
  const parsed = parse(text, { sourceType: 'module', plugins: ['typescript', 'jsx'], tokens: true });
  const program = parsed.program as unknown as Node;
  const upTo = codeLinesUpTo(parsed.tokens as Token[], text.split('\n').length);
  const found: Measured[] = [];
  const visit = (node: Node, assignedTo: string | undefined): void => {
    let name = node.type === 'VariableDeclarator' ? ((node.id?.name as string | undefined) ?? assignedTo) : assignedTo;
    if (isFunction(node) && node.loc) {
      const own = node.id?.name ?? node.key?.name ?? name ?? '(anonymous)';
      found.push({ key: `${file} ${own}`, lines: upTo[node.loc.end.line]! - upTo[node.loc.start.line - 1]! });
      name = undefined;
    }
    for (const child of childrenOf(node)) visit(child, name);
  };
  visit(program, undefined);
  return found;
}

describe('function length', () => {
  const measured = Object.entries(SOURCES).flatMap(functionsIn);

  it('keeps every function in src within its line limit', () => {
    const tooLong = measured
      .filter(({ key, lines }) => lines > (LONG_FUNCTIONS[key] ?? MAX_LINES))
      .map(({ key, lines }) => `${key}: ${lines} lines of code, limit ${LONG_FUNCTIONS[key] ?? MAX_LINES}`);
    expect(tooLong, 'Divide the function rather than raise its limit or add it to the list').toEqual([]);
  });

  it('lists only functions that are still long', () => {
    const long = new Set(measured.filter(({ lines }) => lines > MAX_LINES).map(({ key }) => key));
    const fitNow = Object.keys(LONG_FUNCTIONS).filter((key) => !long.has(key));
    expect(fitNow, `These have ${MAX_LINES} lines of code or fewer now, or are gone: take them out of LONG_FUNCTIONS`).toEqual([]);
  });
});
