// @vitest-environment node
/**
 * Code that no part of the app uses is taken out, so that nobody reads, tests or changes it for nothing (25 Dec 2026: 21
 * such functions had stayed behind after the screens that used them changed). A name exported from src/ is used
 * somewhere in src/, or it is on the list of what only tests and tools ask for. That list may only get shorter, but
 * for a function that lets a test start afresh or look inside.
 */
import { describe, expect, it } from 'vitest';

/** Exported for tests and for the scripts in tools/. */
const ONLY_FOR_TESTS_AND_TOOLS: readonly string[] = [
  'chineseAnalyser',
  'classifyGesture',
  'closeDatabases',
  'closeNoteDatabase',
  'closePhraseDatabase',
  'contrastRatio',
  'countChanges',
  'countedBefore',
  'fitsRoot',
  'forgetCompounds',
  'forgetFamilies',
  'forgetLastPress',
  'forgetLookedVariants',
  'forgetMisses',
  'forgetMissesInMemory',
  'forgetParticleVerbs',
  'forgetPhraseLookups',
  'forgetRemembered',
  'forgetShownForms',
  'forgetSimpleEnglish',
  'forgetTriedInVain',
  'formHint',
  'getAllWords',
  'hasPhraseHelp',
  'highlightWords',
  'isLeftOutOfBackup',
  'kiwiAnalyser',
  'languageParadigms',
  'lastDays',
  'levelWordOf',
  'loadTableTexts',
  'parseExpressions',
  'parseFamilies',
  'parseFormTable',
  'parseGlosses',
  'parseHyphenatedWords',
  'parsePatterns',
  'parseUsualForms',
  'parseUsualSpellings',
  'parseWordTypes',
  'parseWordPairs',
  'pdfChapters',
  'reloadWhatChanged',
  'resetNetworkState',
  'resumeEndpoint',
  'setHyphenatedWords',
  'setStarterPages',
  'setWordTypes',
  'sharedLookupsRunning',
  'storyStart',
  'sudachiAnalyser',
  'timesInBook',
  'translatedCount',
  'unwrapWords',
  'useDictionaryStorage',
  'useFormsStorage',
  'useGrammarLists',
  'useGrammarSenses',
  'useUsualSenses',
  'wordFromTranslations',
  'wordsMarked',
];

const SOURCES = Object.entries(import.meta.glob<string>(['../../src/**/*.{ts,tsx}', '!../../src/**/*.d.ts'], { query: '?raw', import: 'default', eager: true }));

const withoutComments = (code: string): string => code.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gmu, '');
const EXPORTED = /^export (?:async )?(?:function|const|class) (\w+)/gmu;

describe('exported names', () => {
  const code = SOURCES.map(([, text]) => withoutComments(text));
  const mentions = new Map<string, number>();
  for (const text of code) for (const [name] of text.matchAll(/[\p{L}_$][\p{L}\p{N}_$]*/gu)) mentions.set(name, (mentions.get(name) ?? 0) + 1);
  const exported = new Set(code.flatMap((text) => [...text.matchAll(EXPORTED)].map((match) => match[1]!)));
  const unused = [...exported].filter((name) => mentions.get(name) === 1).sort();

  it('are used in the app', () => {
    expect(unused.filter((name) => !ONLY_FOR_TESTS_AND_TOOLS.includes(name)), 'no part of the app uses these: take them out').toEqual([]);
  });

  it('are on the list for tests only while the app does not use them', () => {
    expect(ONLY_FOR_TESTS_AND_TOOLS.filter((name) => !unused.includes(name)), 'take these off the list').toEqual([]);
  });
});
