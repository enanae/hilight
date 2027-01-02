// @vitest-environment node
/**
 * One rule, one place (Ane, 25 Dec 2026: "we don't want important things like this to be spread out a million different
 * places across the code"). Each rule below has the file that decides it. No other file may decide it again: it asks
 * that file. The files that still decided it for themselves on that day are listed, and the lists may only get shorter.
 *
 * docs/one-place.md says where every rule lives, also the ones that no test can find.
 */
import { describe, expect, it, vi } from 'vitest';
import { WAIT_SHOWN_MS } from '../../src/app/use-arrives-after-wait';

// Typed by hand: the project has no @types/node.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

interface Rule {
  rule: string;
  home: string;
  /** What a line has in it that decides the rule. */
  decides: RegExp;
  /** Files that still decide it for themselves. Take a file off once it asks the home. */
  still: readonly string[];
  /** Files with the same code for something else, which the rule is not about. */
  notAbout?: readonly string[];
}

const RULES: readonly Rule[] = [
  {
    rule: 'whether there is more to read above or below (markMoreToRead)',
    home: 'src/app/more-to-read.ts',
    decides: /data-more-(above|below)|dataset\.more(Above|Below)/,
    still: [],
  },
  {
    rule: 'whether the reader is offline',
    home: 'src/dictionary/network.ts',
    decides: /navigator\.onLine/,
    still: [],
  },
  {
    rule: 'what a book is called (titleOf, shownTitle, titleNow)',
    home: 'src/app/book-titles.ts',
    // A title the reader sees: in a tag, or put into a sentence.
    decides: /[{(,]\s*(?:sitting|ahead\.book|row)\.(?:title|book)\}|\$\{(?:sitting|book|ahead\.book)\.title\}|\btitles\.value\[/,
    still: [],
    // The books on the shelf, which are renamed there (renameShelfBook), and the title written into a pasted text's file.
    notAbout: ['src/import/pasted-text.ts', 'src/app/components/RunningHead.tsx', 'src/app/components/HomeBooks.tsx'],
  },
  {
    rule: 'how wide a phone or a computer is',
    home: 'src/screen-size.ts',
    decides: /innerWidth\s*(?:<=?|>=?)|\((?:min|max)-(?:width|height):\s*[\d.]+(?:px|rem)\)/,
    still: ['src/app/components/NoteField.tsx', 'src/app/components/settings/PageTab.tsx', 'src/app/components/sort/SortView.tsx', 'src/app/use-media.ts', 'src/app/window-width.ts'],
  },
  {
    rule: 'the red button that deletes, and how long it waits (DeleteButton, useDeliberatePress)',
    home: 'src/app/components/DeleteButton.tsx',
    decides: /\bbtn-danger\b/,
    still: ['src/app/components/settings/parts.tsx'],
  },
  {
    rule: 'how the words of a wait are shown (WaitWords)',
    home: 'src/app/components/WaitWords.tsx',
    decides: /\bhl-wait-words\b|<(p|span)[^>]*>(Looking (up|for|through)|Translating|Finding the|Loading the|Counting the)\b|[?:] '(Looking up|Translating|Finding the|Counting the)\b/,
    // A chapter's end is in the book's own page, which has its own styles.
    still: ['src/app/chapter-end.tsx'],
    // Words for a screen reader over grey lines, a button's own words, and words that are handed to WaitWords.
    notAbout: ['src/app/components/practice/card-parts.tsx', 'src/app/components/word-panel/LowLine.tsx', 'src/app/components/word-panel/use-phrase-definition.tsx'],
  },
  {
    rule: 'how much of the story is read, up to the reader’s place',
    home: 'src/app/reader-place.ts',
    decides: /\bstoryProgress\b/,
    still: [],
    // The page on screen, which the bottom bar and the foot of a vertical page count, and whether it is the story's last.
    notAbout: ['src/app/story-range.ts', 'src/app/chapter-place.ts', 'src/app/components/Footline.tsx', 'src/app/back-to-place.ts'],
  },
  {
    rule: 'what counts as the same day, today and yesterday',
    home: 'src/days.ts',
    decides: /Date\.UTC\(|\.toDateString\(|\.setDate\(|\bnow - (?:DAY_MS|24 \* 60 \* 60 \* 1000)\b/,
    still: [],
  },
  {
    rule: 'what Escape closes (useEscapeCloses)',
    home: 'src/app/escape.ts',
    decides: /'Escape'/,
    still: [],
    // Whole places and the word card, which come after what escape.ts closes; the names of the keys; fields that put back or keep what was typed; and a sheet that lets the key through.
    notAbout: [
      'src/app/shortcuts.ts',
      'src/app/components/Modal.tsx',
      'src/app/components/vocab/list-keys.ts',
      'src/app/components/vocab/use-list-keys.ts',
      'src/app/action-keys.ts',
      'src/app/components/NoteField.tsx',
      'src/app/components/settings/DictionaryChoices.tsx',
      'src/app/components/word-panel/PhraseDefinition.tsx',
      'src/app/components/practice/PracticeSheet.tsx',
    ],
  },
  {
    rule: 'what a place is called, on a button or over the place',
    home: 'src/app/place-names.ts',
    decides: /\b(?:name|label|title|settings|help): '(?:Vocabulary|Practice|Sort words|Text|Word panel|Contents|Reading log|Backups|Settings|Help|Home)'|\b(?:title|aria-label)="(?:Vocabulary|Practice|Sort words|Text|Word panel|Contents|Reading log|Backups|Settings|Help|Home)"|>(?:Vocabulary|Practice|Sort words|Text|Word panel|Contents|Reading log|Backups|Settings|Help|Home)</,
    still: [],
  },
  {
    rule: 'how a download arrives, is checked and is given up',
    home: 'src/downloads/fetch-checked.ts',
    decides: /\.getReader\(/,
    still: [],
  },
  {
    rule: 'where a download is kept (createFileStore, browserAccess)',
    home: 'src/downloads/file-store.ts',
    decides: /\bcaches\.open\(/,
    still: [],
    // The splits of a book are made on the device, the Storage page counts every cache, and the voice only reads its files.
    notAbout: ['src/text/analysers/kept-splits.ts', 'src/app/space.ts', 'src/voice/voice.worker.ts'],
  },
];

const SOURCES = Object.entries(import.meta.glob<string>(['../../src/**/*.{ts,tsx}', '!../../src/**/*.d.ts'], { query: '?raw', import: 'default', eager: true })).map(
  ([path, text]) => [path.replace('../../', ''), text] as const,
);

const isComment = (line: string): boolean => /^\s*(?:\*|\/\/|\/\*|\{\/\*)/.test(line);

/** The files other than the rule's home with a line of code that decides the rule. */
function decidedElsewhere({ home, decides, notAbout = [] }: Rule): string[] {
  return SOURCES.filter(([file, text]) => file !== home && !notAbout.includes(file) && text.split('\n').some((line) => !isComment(line) && decides.test(line)))
    .map(([file]) => file)
    .sort();
}

describe('one rule, one place', () => {
  it('a wait is shown after the same time in the code and in the CSS', () => {
    expect(readFileSync('src/styles/theme-tokens.css', 'utf8')).toMatch(new RegExp(`--wait-shown: ${WAIT_SHOWN_MS / 1000}s;`));
  });

  it.each(RULES)('$rule is decided in $home', (rule) => {
    const home = SOURCES.find(([file]) => file === rule.home)?.[1] ?? '';
    expect(home.split('\n').some((line) => rule.decides.test(line)), `${rule.home} no longer decides ${rule.rule}: name its new home here and in docs/one-place.md`).toBe(true);
    const elsewhere = decidedElsewhere(rule);
    expect(elsewhere.filter((file) => !rule.still.includes(file)), `these files decide ${rule.rule} again: ask ${rule.home} instead`).toEqual([]);
    expect(rule.still.filter((file) => !elsewhere.includes(file)), `these files no longer decide ${rule.rule}: take them off the list`).toEqual([]);
  });
});
