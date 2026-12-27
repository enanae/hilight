// @vitest-environment node
/**
 * Keeps functions in src from growing long. The giant functions shrank in December splits and grew back within days
 * (createReader 1,568 -> 1,676 lines, PracticeView 869 -> 975 between 11 and 14 Dec), because nothing stopped them.
 * With a limit of 300 lines the longest one was then cut in half, while the functions over 100 went from 61 to 72.
 *
 * A function may have at most MAX_LINES lines. The ones longer than that on 26 Dec 2026 are listed in LONG_FUNCTIONS and
 * may not grow. The list only gets shorter: after dividing a function, lower its number there, or take it out once it
 * fits under MAX_LINES. Divide a function where it does several things, not only to get under the number.
 */
import { parse } from '@babel/parser';
import { describe, expect, it } from 'vitest';

const MAX_LINES = 100;

/** The functions longer than MAX_LINES on 26 Dec 2026, by "file name", with their length then. Add none. */
const LONG_FUNCTIONS: Readonly<Record<string, number>> = {
  'src/reader/reader.ts createReader': 672,
  'src/vocab/vocabulary.ts createVocabulary': 469,
  'src/app/components/VocabPanel.tsx VocabPanel': 302,
  'src/app/components/use-sheet-drag.ts useSheetDrag': 296,
  'src/epub/epub.ts openEpub': 293,
  'src/phrases/forms.ts createFormStore': 293,
  'src/downloads/file-store.ts createFileStore': 290,
  'src/reader/gestures.ts listenForWordGestures': 281,
  'src/reader/section-marking.ts createSectionMarking': 276,
  'src/reader/vertical-pages.ts startVerticalPages': 262,
  'src/app/components/PhraseTranslation.tsx PhraseTranslation': 254,
  'src/notes/store.ts createNoteStore': 253,
  'src/app/components/PhraseSheet.tsx PhraseSheet': 222,
  'src/app/components/word-panel/LowLine.tsx PhraseLowLine': 201,
  'src/phrases/store.ts createPhraseStore': 201,
  'src/app/components/practice/StepCard.tsx WordCard': 196,
  'src/app/components/practice/SessionEnd.tsx SessionEnd': 192,
  'src/dictionary/fetch-ahead.ts createFetchAhead': 191,
  'src/app/components/TocPanel.tsx TocPanel': 186,
  'src/app/components/sort/SortView.tsx SortScreens': 182,
  'src/app/components/DefinitionPopup.tsx DefinitionPopup': 181,
  'src/app/components/vocab/PanelWord.tsx PanelWord': 178,
  'src/app/components/vocab/use-list-scroll.ts useListScroll': 163,
  'src/app/components/word-panel/LowLine.tsx LowLine': 161,
  'src/reader/far-text.ts followFarText': 158,
  'src/app/components/word-panel/WordPanelBody.tsx WordPanelBody': 157,
  'src/app/components/practice/use-session-cards.ts useSessionCards': 150,
  'src/app/components/practice/use-practice-run.ts usePracticeRun': 149,
  'src/app/components/Toasts.tsx Toasts': 148,
  'src/app/components/practice/use-practice-items.ts usePracticeItems': 148,
  'src/reader/page-place.ts createPagePlace': 145,
  'src/app/components/sort/SortEnd.tsx SortEnd': 144,
  'src/dictionary/fetch-ahead-page.ts startFetchAhead': 142,
  'src/phrases/expressions.ts expressionAt': 141,
  'src/app/components/practice/StartChoice.tsx StartChoice': 139,
  'src/app/components/practice/StepCard.tsx PhraseCard': 139,
  'src/app/components/settings/BookCard.tsx useCardGestures': 136,
  'src/app/components/settings/BookCard.tsx (anonymous)': 134,
  'src/app/components/PracticeView.tsx PracticeView': 133,
  'src/app/components/sort/RoundMarkRest.tsx RoundMarkRest': 129,
  'src/app/components/BookAsRead.tsx BookAsRead': 128,
  'src/app/components/vocab/WordSheet.tsx WordSheet': 128,
  'src/app/App.tsx App': 127,
  'src/app/components/Modal.tsx Modal': 126,
  'src/app/components/vocab/use-lemmas.ts useLemmas': 126,
  'src/app/components/word-panel/MarkedPhrase.tsx MarkedPhrasePanel': 126,
  'src/app/open-book.ts openBookFile': 126,
  'src/app/use-record.ts startUseRecord': 126,
  'src/app/components/vocab/PhraseDefinitionLine.tsx PhraseDefinitionLine': 125,
  'src/forms/table.ts tableFromIndex': 125,
  'src/app/components/word-panel/use-sheet-spring.ts useSheetSpring': 122,
  'src/app/components/Footline.tsx Footline': 118,
  'src/app/components/vocab/use-sought-word.ts useSoughtWord': 116,
  'src/reader/section-screens.ts createSectionScreens': 115,
  'src/app/components/RunningHead.tsx RunningHead': 113,
  'src/app/swipe-close.ts listenForSwipeDown': 112,
  'src/app/page-room.ts makeRoomForColumn': 111,
  'src/app/components/TocPanel.tsx TocEntries': 110,
  'src/app/components/settings/StepSample.tsx StepSample': 110,
  'src/reader/scroller-watch.ts watchScroller': 110,
  'src/app/components/vocab/FamilyTree.tsx FamilyTree': 108,
  'src/app/components/settings/MarksTab.tsx MarksTab': 107,
  'src/forms/paradigms.ts readParadigms': 107,
  'src/app/components/vocab/use-listed-rows.ts useListedRows': 106,
  'src/app/components/NoteField.tsx NoteEditor': 105,
  'src/app/components/PanelResizer.tsx PanelResizer': 104,
  'src/app/components/TocPanel.tsx (anonymous)': 104,
  'src/app/components/sort/SortStart.tsx SortStart': 104,
  'src/app/components/vocab/WordSheet.tsx FormsTab': 103,
  'src/reader/section-word-index.ts createSectionWordIndex': 103,
  'src/text/analysers/prepared.ts readyForBook': 102,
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
  const measured = Object.entries(SOURCES).flatMap(functionsIn);

  it('keeps every function in src within its line limit', () => {
    const tooLong = measured
      .filter(({ key, lines }) => lines > (LONG_FUNCTIONS[key] ?? MAX_LINES))
      .map(({ key, lines }) => `${key}: ${lines} lines, limit ${LONG_FUNCTIONS[key] ?? MAX_LINES}`);
    expect(tooLong, 'Divide the function rather than raise its limit or add it to the list').toEqual([]);
  });

  it('lists only functions that are still long', () => {
    const long = new Set(measured.filter(({ lines }) => lines > MAX_LINES).map(({ key }) => key));
    const fitNow = Object.keys(LONG_FUNCTIONS).filter((key) => !long.has(key));
    expect(fitNow, `These have ${MAX_LINES} lines or fewer now, or are gone: take them out of LONG_FUNCTIONS`).toEqual([]);
  });
});
