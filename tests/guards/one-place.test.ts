// @vitest-environment node
/**
 * One rule, one place (Ane, 25 Dec 2026: "we don't want important things like this to be spread out a million different
 * places across the code"). Each rule below has the file that decides it. No other file may decide it again: it asks
 * that file. The files that still decided it for themselves on that day are listed, and the lists may only get shorter.
 *
 * docs/one-place.md says where every rule lives, also the ones that no test can find.
 */
import { describe, expect, it } from 'vitest';

interface Rule {
  rule: string;
  home: string;
  /** What a line has in it that decides the rule. */
  decides: RegExp;
  /** Files that still decide it for themselves. Take a file off once it asks the home. */
  still: readonly string[];
}

const RULES: readonly Rule[] = [
  {
    rule: 'whether the reader is offline',
    home: 'src/dictionary/network.ts',
    decides: /navigator\.onLine/,
    still: [
      'src/app/async-errors.ts',
      'src/app/components/PhraseTranslation.tsx',
      'src/app/components/vocab/PhraseDefinitionLine.tsx',
      'src/app/components/vocab/meaning.ts',
      'src/app/components/vocab/use-lemmas.ts',
      'src/app/components/word-panel/PhraseDefinition.tsx',
      'src/dictionary/fetch-ahead-page.ts',
      'src/dictionary/lookup.ts',
      'src/dictionary/offline-dictionary.ts',
      'src/import/convert.ts',
      'src/phrases/fill-in.ts',
      'src/phrases/why-none.ts',
      'src/translate/files.ts',
    ],
  },
  {
    rule: 'how wide a phone or a computer is',
    home: 'src/screen-size.ts',
    decides: /innerWidth\s*(?:<=?|>=?)|\((?:min|max)-(?:width|height):\s*[\d.]+(?:px|rem)\)/,
    still: ['src/app/components/NoteField.tsx', 'src/app/components/settings/PageTab.tsx', 'src/app/components/sort/SortView.tsx', 'src/app/use-media.ts', 'src/app/window-width.ts'],
  },
  {
    rule: 'the red button that deletes, and how long it waits (DeleteButton, useDeliberatePress)',
    home: 'src/app/components/settings/parts.tsx',
    decides: /class="[^"]*\bbtn-danger\b/,
    still: ['src/app/components/diary/DiaryBook.tsx', 'src/app/components/settings/MarksTab.tsx', 'src/app/components/vocab/ListFilter.tsx'],
  },
];

const SOURCES = Object.entries(import.meta.glob<string>(['../../src/**/*.{ts,tsx}', '!../../src/**/*.d.ts'], { query: '?raw', import: 'default', eager: true })).map(
  ([path, text]) => [path.replace('../../', ''), text] as const,
);

const isComment = (line: string): boolean => /^\s*(?:\*|\/\/|\/\*|\{\/\*)/.test(line);

/** The files other than the rule's home with a line of code that decides the rule. */
function decidedElsewhere({ home, decides }: Rule): string[] {
  return SOURCES.filter(([file, text]) => file !== home && text.split('\n').some((line) => !isComment(line) && decides.test(line)))
    .map(([file]) => file)
    .sort();
}

describe('one rule, one place', () => {
  it.each(RULES)('$rule is decided in $home', (rule) => {
    const home = SOURCES.find(([file]) => file === rule.home)?.[1] ?? '';
    expect(home.split('\n').some((line) => rule.decides.test(line)), `${rule.home} no longer decides ${rule.rule}: name its new home here and in docs/one-place.md`).toBe(true);
    const elsewhere = decidedElsewhere(rule);
    expect(elsewhere.filter((file) => !rule.still.includes(file)), `these files decide ${rule.rule} again: ask ${rule.home} instead`).toEqual([]);
    expect(rule.still.filter((file) => !elsewhere.includes(file)), `these files no longer decide ${rule.rule}: take them off the list`).toEqual([]);
  });
});
