import { PRACTICE_KEY, storedRecords } from '../src/practice/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupError, DAMAGED_BACKUP, NOT_A_BACKUP, describeRestore, makeBackup, previewCopy, restoreBackup, restoreBackupFile, restoreMessage, settingsThatChange } from '../src/app/backup';
import { sealBackup } from '../src/app/backup-check';
import { correctionList, corrections } from '../src/app/corrections';
import { DEFAULT_LEVELS, withUnknownMark } from '../src/levels/config';
import { bookDirections, chooseDirection, directionOf } from '../src/app/book-direction';
import { FONT_SIZE, fontSize, justify, language, levels, lineSpacing, markUnknown, theme, toasts } from '../src/app/state';
import { fetchAheadSetting } from '../src/dictionary/settings';
import { deleteWords, putLemmas, putWords } from '../src/vocab/db';
import { settleFormTable } from '../src/forms/registry';
import { vocabulary } from '../src/vocab/vocabulary';
import { phraseStore, type SavedPhrase } from '../src/phrases/store';

const CORRECTIONS = {
  es: { joins: ['casa blanca'], splits: [], forms: [{ printed: 'casas', form: 'casa' }], names: ['Albus'] },
  ko: { joins: [], splits: [{ text: '대학생이', parts: ['대학생', '이'] }], forms: [], names: [] },
};

/** Forget every saved word and every stored setting, as a fresh browser profile has them. */
async function freshProfile(): Promise<void> {
  for (const lang of ['es', 'fr', 'ko']) {
    await vocabulary.set(lang, vocabulary.saved(lang).map((w) => ({ word: w.word, level: 0 })));
  }
  localStorage.clear();
  fontSize.value = FONT_SIZE.default;
  lineSpacing.value = 'normal';
  justify.value = 'auto';
  levels.value = DEFAULT_LEVELS;
  bookDirections.value = {};
  theme.value = 'system';
  language.value = 'en';
  localStorage.clear();
}

async function saved(lang: string): Promise<Record<string, number>> {
  await vocabulary.load(lang);
  return Object.fromEntries(vocabulary.saved(lang).map((w) => [w.word, w.level]));
}

beforeEach(freshProfile);

describe('a backup', () => {
  it('holds the words of every language and the reader\'s own settings', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    await vocabulary.set('fr', [{ word: 'chat', level: 2 }]);
    localStorage.setItem('hilight-corrections', JSON.stringify(CORRECTIONS));
    localStorage.setItem('hilight-analysers', JSON.stringify({ es: 'yes', ko: 'no' }));
    localStorage.setItem('hilight-dict-settings', JSON.stringify({ fr: { provider: 'custom', urlTemplate: 'https://x/{word}' } }));
    localStorage.setItem('hilight-book-languages', JSON.stringify([{ book: 'Libro\nAutora', language: 'es' }]));
    localStorage.setItem('hilight-book-positions', JSON.stringify([{ book: 'Libro\nAutora', sectionIndex: 3, scrollFraction: 0.25 }]));
    localStorage.setItem('hilight-text-size', '20');
    localStorage.setItem('hilight-book-directions', JSON.stringify({ '駅の地図\n山田花子': 'across' }));
    localStorage.setItem('hilight-theme', 'sepia');
    localStorage.setItem('hilight-line-spacing', 'loose');
    localStorage.setItem('hilight-justify', 'off');
    localStorage.setItem('hilight-mark-unknown', 'off');
    localStorage.setItem('hilight-lang', 'fr');

    const backup = await makeBackup();
    expect(backup.app).toBe('hilight');
    expect(backup.backup).toBe(1);
    expect(new Date(backup.created).getTime()).not.toBeNaN();
    expect([...backup.words].sort((a, b) => a.word.localeCompare(b.word))).toEqual([
      { language: 'es', word: 'casa', level: 1, changed: expect.any(Number) },
      { language: 'fr', word: 'chat', level: 2, changed: expect.any(Number) },
      { language: 'es', word: 'perro', level: 2, changed: expect.any(Number) },
    ]);
    expect(Object.keys(backup.settings).sort()).toEqual(
      [
        'analysers',
        'bookDirections',
        'bookLanguages',
        'bookPositions',
        'corrections',
        'dictionaries',
        'fontSize',
        'justify',
        'language',
        'lineSpacing',
        'markUnknown',
        'theme',
      ],
    );
    expect(backup.settings.corrections).toEqual(CORRECTIONS);
    expect(backup.settings.bookPositions).toEqual([{ book: 'Libro\nAutora', sectionIndex: 3, scrollFraction: 0.25 }]);
  });

  it('leaves out the state of this device', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    await putLemmas('es', new Map([['gatos', 'gato']]));
    localStorage.setItem('hilight-analyser-timings', JSON.stringify({ ja: { downloadMs: 1, startMs: 2, cached: true } }));
    localStorage.setItem('hilight-analysers-converted', JSON.stringify(['es']));
    localStorage.setItem('hilight-deleted-definition-sources', JSON.stringify(['old']));
    // A value no timestamp in the backup can contain (its milliseconds have three digits), so the check below is not up to the clock.
    localStorage.setItem('hilight-ref-split', '0.613579');
    localStorage.setItem('hilight-book-text-lengths', JSON.stringify([{ book: 'Libro\nAutora', lengths: [5, 900] }]));

    const text = JSON.stringify(await makeBackup());
    for (const left of ['timings', 'converted', 'deleted-definition', 'ref-split', '0.613579', 'lengths', 'gatos', 'rules', 'downloadMs']) {
      expect(text).not.toContain(left);
    }
    expect(JSON.parse(text).settings).toEqual({});
  });

  it('restores the same words, corrections and settings on a fresh profile', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    await vocabulary.set('ko', [{ word: '대학생', level: 2 }]);
    localStorage.setItem('hilight-corrections', JSON.stringify(CORRECTIONS));
    localStorage.setItem('hilight-analysers', JSON.stringify({ es: 'yes' }));
    localStorage.setItem('hilight-text-size', '20');
    chooseDirection({ title: '駅の地図', author: '山田花子' }, 'across');
    localStorage.setItem('hilight-theme', 'dark');
    localStorage.setItem('hilight-line-spacing', 'tight');
    localStorage.setItem('hilight-justify', 'on');
    localStorage.setItem('hilight-mark-unknown', 'off');
    localStorage.setItem('hilight-lang', 'ko');
    const before = await makeBackup();
    const file = JSON.parse(JSON.stringify(before)) as unknown;

    await freshProfile();
    expect(await saved('es')).toEqual({});
    const summary = await restoreBackup(file);

    expect(await saved('es')).toEqual({ casa: 1, perro: 2 });
    expect(await saved('ko')).toEqual({ 대학생: 2 });
    expect(JSON.parse(localStorage.getItem('hilight-corrections') ?? 'null')).toEqual(CORRECTIONS);
    expect(Object.keys(corrections.value).sort()).toEqual(['es', 'ko']);
    expect(corrections.value.es?.forms).toEqual([{ printed: 'casas', form: 'casa' }]);
    expect(JSON.parse(localStorage.getItem('hilight-analysers') ?? 'null')).toEqual({ es: 'yes' });
    expect(fontSize.value).toBe(20);
    expect(directionOf({ title: '駅の地図', author: '山田花子', vertical: true })).toBe('across');
    expect(theme.value).toBe('dark');
    expect(lineSpacing.value).toBe('tight');
    expect(justify.value).toBe('on');
    expect(markUnknown.value).toBe(false);
    expect(localStorage.getItem('hilight-lang')).toBe('ko');

    expect(summary).toMatchObject({ kind: 'backup', words: 3, languages: 2, corrections: 4, reload: false, language: 'ko' });
    expect(describeRestore(summary)).toBe(
      'Added from the backup: 3 words in 2 languages and 4 corrections. Settings changed to match the backup: language packs, text size, line spacing, justify text, levels and how they look, colours and book language. Reload the page to apply settings.',
    );
    // A second backup of the restored profile holds the same, and now also the configuration that says "No mark" for Unknown.
    const after = await makeBackup();
    const { levels: restoredLevels, ...restSettings } = after.settings;
    expect((restoredLevels as { style: string }[])[0]!.style).toBe('none');
    // The words also say that they came from a backup.
    const words = (before.words as object[]).map((word) => ({ ...word, how: 'copy' }));
    expect({ ...after, settings: restSettings, created: '' }).toEqual({ ...before, words, created: '' });
  });

  it('restores a backup made before the Unknown level could be "No mark" to the same look', async () => {
    const before = (markUnknownValue: 'on' | 'off', extra: Record<string, unknown> = {}) => ({
      app: 'hilight', backup: 1, created: '', words: [], settings: { markUnknown: markUnknownValue, ...extra },
    });
    // Switch off, no configuration in the file: the device's own configuration, with Unknown unmarked.
    await restoreBackup(before('off'));
    expect(markUnknown.value).toBe(false);
    expect(levels.value[0]).toMatchObject({ name: 'Unknown', style: 'none' });
    expect(levels.value[1]).toMatchObject({ name: 'Learning', style: 'highlight' });
    expect(localStorage.getItem('hilight-mark-unknown')).toBe('off');
    // Switch on, no configuration: marked again.
    await restoreBackup(before('on'));
    expect(markUnknown.value).toBe(true);
    expect(levels.value[0]!.style).toBe('underline');
    expect(localStorage.getItem('hilight-mark-unknown')).toBe('on');
    // Switch off with a configuration that underlines unknown words: the configuration is kept, Unknown unmarked.
    const own = [
      { id: 0, name: 'Strange', color: 'teal', style: 'underline' },
      { id: 1, name: 'Nouns', color: 'red', style: 'text' },
      { id: 2, name: 'Known', color: 'green', style: 'none' },
    ];
    await restoreBackup(before('off', { levels: own }));
    expect(levels.value).toEqual([{ ...own[0], style: 'none' }, own[1], own[2]]);
    expect(markUnknown.value).toBe(false);
    // A backup of this version agrees with itself.
    const made = await makeBackup();
    await freshProfile();
    await restoreBackup(JSON.parse(JSON.stringify(made)));
    expect(levels.value[0]).toMatchObject({ name: 'Strange', style: 'none' });
    expect(markUnknown.value).toBe(false);
  });

  it('merges words: for each word the level that changed last stays, other words stay (KW1)', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'luna', level: 2 }, { word: 'sol', level: 1 }]);
    const set = vocabulary.changedAt('es', 'casa')!;
    const summary = await restoreBackup({
      app: 'hilight',
      backup: 1,
      created: '',
      words: [
        // Changed later in the file: the file's level.
        { language: 'es', word: 'casa', level: 2, changed: set + 1000 },
        // Changed earlier in the file: the level here stays.
        { language: 'es', word: 'luna', level: 1, changed: set - 1000 },
        // No date in the file: it only fills a gap.
        { language: 'es', word: 'sol', level: 2 },
        { language: 'es', word: 'mar', level: 2 },
        // A date from a wrong clock, far ahead: never newer.
        { language: 'es', word: 'luna', level: 3, changed: set + 30 * 86_400_000 },
      ],
      settings: {},
    });
    expect(await saved('es')).toEqual({ casa: 2, luna: 2, sol: 1, mar: 2 });
    expect(summary.words).toBe(2);
    expect(summary.kept).toBe(2);
    expect(describeRestore(summary)).toBe('Added from the backup: 2 words in 1 language. 2 words you changed here after this backup was made stay as they are.');
    // The file's date comes with its level.
    expect(vocabulary.changedAt('es', 'casa')).toBe(set + 1000);
  });

  it('an empty device never counts as newer: every word of the file comes', async () => {
    await restoreBackup({ app: 'hilight', backup: 1, created: '', words: [{ language: 'es', word: 'casa', level: 2, changed: 5 }, { language: 'es', word: 'luna', level: 1 }], settings: {} });
    expect(await saved('es')).toEqual({ casa: 2, luna: 1 });
  });

  it('asks for no reload when the language is the one open', async () => {
    const summary = await restoreBackup({ app: 'hilight', backup: 1, words: [], settings: { language: language.value, fontSize: 18 } });
    expect(summary.reload).toBe(false);
    expect(describeRestore(summary)).toBe('Settings changed to match the backup: text size.');
  });

  it('carries "Share anonymous usage data" turned off, and never turns it back on (promise N-Settings-01)', async () => {
    const { setVisitCount, visitCountOn } = await import('../src/app/visit-count');
    try {
      setVisitCount(false);
      const backup = await makeBackup();
      expect(backup.settings.visitCount).toEqual({ off: true });
      setVisitCount(true);
      const summary = await restoreBackup(backup);
      expect(visitCountOn.value).toBe(false);
      expect(describeRestore(summary)).toContain('sharing anonymous usage data (turned off)');
      // A file can only carry it turned off: one that says otherwise changes nothing here.
      await restoreBackup({ app: 'hilight', backup: 1, created: '', words: [], settings: { visitCount: { off: false } } });
      expect(visitCountOn.value).toBe(false);
      setVisitCount(true);
      expect((await makeBackup()).settings.visitCount).toBeUndefined();
    } finally {
      setVisitCount(true);
    }
  });

  it('drops garbage inside a valid backup and restores the rest', async () => {
    const summary = await restoreBackup({
      app: 'hilight',
      backup: 1,
      words: [
        { language: 'es', word: 'casa', level: 1 },
        { language: 'es', word: 'mal', level: 6 },
        { language: 7, word: 'x', level: 1 },
        'text',
        null,
      ],
      settings: {
        corrections: ['not', 'an object'],
        analysers: { es: 'maybe', fr: 'yes' },
        bookLanguages: [{ book: 'A', language: 'es' }, { book: 5 }, 'x'],
        dictionaries: { es: { urlTemplate: 7 }, fr: { urlTemplate: 'https://x/{word}' } },
        fontSize: 'huge',
        bookDirections: { A: 'sideways' },
        theme: 'neon',
        unknownSetting: 1,
      },
      extra: true,
    });
    expect(await saved('es')).toEqual({ casa: 1 });
    expect(summary).toMatchObject({ words: 1, corrections: 0, settings: 2, dictionariesSkipped: true });
    expect(JSON.parse(localStorage.getItem('hilight-analysers') ?? 'null')).toEqual({ fr: 'yes' });
    expect(JSON.parse(localStorage.getItem('hilight-book-languages') ?? 'null')).toEqual([{ book: 'A', language: 'es' }]);
    expect(localStorage.getItem('hilight-dict-settings')).toBeNull();
    expect(localStorage.getItem('hilight-corrections')).toBeNull();
    expect(localStorage.getItem('hilight-text-size')).toBeNull();
    expect(localStorage.getItem('hilight-book-directions')).toBeNull();
    expect(localStorage.getItem('hilight-theme')).toBeNull();
    // The reminder's count of changed words is the app's own bookkeeping of the restored word, not a restored setting.
    expect(Object.keys(localStorage).filter((k) => k !== 'hilight-backup-reminder').sort()).toEqual(['hilight-analysers', 'hilight-book-languages']);
  });

  it('keeps and restores the "Look up words in advance" setting, and ignores a value it does not know', async () => {
    localStorage.setItem('hilight-fetch-ahead', 'always');
    expect((await makeBackup()).settings.fetchAhead).toBe('always');
    fetchAheadSetting.value = 'wifi';
    await restoreBackup({ app: 'hilight', backup: 1, words: [], settings: { fetchAhead: 'off' } });
    expect(fetchAheadSetting.value).toBe('off');
    expect(localStorage.getItem('hilight-fetch-ahead')).toBe('off');
    await restoreBackup({ app: 'hilight', backup: 1, words: [], settings: { fetchAhead: 'sometimes' } });
    expect(fetchAheadSetting.value).toBe('off');
  });

  it('clamps a font size from a file to the allowed range', async () => {
    await restoreBackup({ app: 'hilight', backup: 1, settings: { fontSize: 400 } });
    expect(fontSize.value).toBe(FONT_SIZE.max);
  });
});

describe('a backup of many languages', () => {
  // Ane, 20 Dec 2026: a backup read every language's words into memory at once, and kept them there.
  it('takes the words of a language not in memory as stored, without reading them in', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    await putWords([
      { language: 'de', word: 'haus', level: 2, changed: 1 },
      { language: 'de', word: 'baum', level: 1, changed: 2 },
      { language: 'zz', word: 'old', level: 1 },
    ]);
    const backup = await makeBackup();
    expect(vocabulary.inMemory('de')).toBe(false);
    expect(backup.words.filter((w) => w.language !== 'es').sort((a, b) => a.word.localeCompare(b.word))).toEqual([
      { language: 'de', word: 'baum', level: 1, changed: 2 },
      { language: 'de', word: 'haus', level: 2, changed: 1 },
      { language: 'zz', word: 'old', level: 1 },
    ]);
    expect(backup.words.filter((w) => w.language === 'es')).toEqual([{ language: 'es', word: 'casa', level: 1, changed: expect.any(Number) }]);
    await deleteWords('de', ['haus', 'baum']);
    await deleteWords('zz', ['old']);
  });
});

describe('an older word list', () => {
  it('still imports, and says so in its own words', async () => {
    const summary = await restoreBackup([
      { language: 'es', word: 'gato', level: 2 },
      { language: 'fr', word: 'chat', level: 1 },
      { nope: true },
    ]);
    expect(summary).toMatchObject({ kind: 'words', words: 2, languages: 2, settings: 0 });
    expect(describeRestore(summary)).toBe('Imported 2 words.');
    expect(await saved('fr')).toEqual({ chat: 1 });
    expect(describeRestore(await restoreBackup([]))).toBe('No new words were found in that file.');
    expect(describeRestore(await restoreBackup([{ language: 'es', word: 'a', level: 1 }]))).toBe('Imported 1 word.');
  });
});

describe('a file that is not a backup', () => {
  it.each([[null], ['text'], [42], [{}], [{ app: 'other', backup: 1 }], [{ app: 'hilight' }], [{ app: 'hilight', backup: '1' }]])(
    'is refused: %j',
    async (file) => {
      await expect(restoreBackup(file)).rejects.toThrow(new BackupError(NOT_A_BACKUP));
      await expect(restoreBackup(file)).rejects.toBeInstanceOf(BackupError);
    },
  );

  it('is refused when it comes from a different version', async () => {
    await expect(restoreBackup({ app: 'hilight', backup: 2 })).rejects.toThrow('made by a newer version');
  });
});

describe('describeRestore', () => {
  it('names only what the backup held', () => {
    const base = { kind: 'backup', words: 0, languages: 0, phrases: 0, lookups: 0, practice: 0, corrections: 0, settings: 0, reload: false, dictionariesSkipped: false } as const;
    expect(describeRestore({ ...base, words: 1240, languages: 3, corrections: 14, settings: 2, settingNames: ['text size', 'colours'] })).toBe(
      'Added from the backup: 1,240 words in 3 languages and 14 corrections. Settings changed to match the backup: text size and colours.',
    );
    expect(describeRestore({ ...base, words: 1, languages: 1 })).toBe('Added from the backup: 1 word in 1 language.');
    expect(describeRestore({ ...base, corrections: 1 })).toBe('Added from the backup: 1 correction.');
    expect(describeRestore(base)).toBe('Nothing new to add from this backup.');
  });

  it('names the settings the backup changed, and none that it held with the value they have here (R22, stefan-6)', async () => {
    localStorage.setItem('hilight-theme', 'dark');
    localStorage.setItem('hilight-text-size', '18');
    const same = await restoreBackup({ app: 'hilight', backup: 1, words: [{ language: 'es', word: 'casa', level: 1 }], settings: { theme: 'dark', fontSize: 18 } });
    expect(same).toMatchObject({ settings: 0, settingNames: [] });
    expect(describeRestore(same)).toBe('Added from the backup: 1 word in 1 language.');
    const other = await restoreBackup({ app: 'hilight', backup: 1, words: [], settings: { theme: 'sepia', fontSize: 18 } });
    expect(describeRestore(other)).toBe('Settings changed to match the backup: colours.');
  });
});

describe('restoring corrections and book languages', () => {
  const backupWith = (settings: Record<string, unknown>) => ({ app: 'hilight', backup: 1, words: [], settings });
  const stored = () => JSON.parse(localStorage.getItem('hilight-corrections') ?? 'null') as unknown;

  beforeEach(async () => {
    // The device's own corrections, made through a restore into an empty profile.
    await restoreBackup(backupWith({ corrections: CORRECTIONS }));
  });

  it('changes nothing for an empty object', async () => {
    const summary = await restoreBackup(backupWith({ corrections: {} }));
    expect(stored()).toEqual(CORRECTIONS);
    expect(summary.corrections).toBe(0);
    expect(describeRestore(summary)).toBe('Nothing new to add from this backup.');
  });

  it('merges per language and per item: a restored item replaces one about the same text, nothing is removed', async () => {
    const summary = await restoreBackup(
      backupWith({
        corrections: {
          ko: { joins: ['김철수'], splits: [{ text: '대학생이', parts: ['대학', '생이'] }], forms: [], names: [] },
        },
      }),
    );
    expect(summary.corrections).toBe(2);
    expect(stored()).toEqual({
      es: CORRECTIONS.es,
      ko: { joins: ['김철수'], splits: [{ text: '대학생이', parts: ['대학', '생이'] }], forms: [], names: [] },
    });
    expect(corrections.value.es?.names).toEqual(['Albus']);
    expect(corrections.value.ko?.joins).toEqual(['김철수']);
  });

  it('counts and keeps only what the corrections parser keeps', async () => {
    localStorage.clear();
    const summary = await restoreBackup(
      backupWith({ corrections: { es: { joins: ['ice cream', 7, ''], splits: [{ text: 'ab', parts: ['a', 'c'] }], forms: [{ printed: 'x' }], extra: [1, 2] } } }),
    );
    expect(summary.corrections).toBe(1);
    expect(stored()).toEqual({ es: { joins: ['ice cream'], splits: [], forms: [], names: [] } });
  });

  it('merges the language chosen for each book: restored entries win, others stay', async () => {
    localStorage.setItem('hilight-book-languages', JSON.stringify([{ book: 'A', language: 'es' }, { book: 'B', language: 'fr' }]));
    await restoreBackup(backupWith({ bookLanguages: [{ book: 'B', language: 'de' }, { book: 'C', language: 'ko' }] }));
    expect(JSON.parse(localStorage.getItem('hilight-book-languages') ?? 'null')).toEqual([
      { book: 'A', language: 'es' },
      { book: 'B', language: 'de' },
      { book: 'C', language: 'ko' },
    ]);
  });

  it('keeps the list of book languages to 200', async () => {
    const many = (prefix: string) => Array.from({ length: 150 }, (_, i) => ({ book: `${prefix}${i}`, language: 'es' }));
    localStorage.setItem('hilight-book-languages', JSON.stringify(many('device')));
    await restoreBackup(backupWith({ bookLanguages: many('file') }));
    const list = JSON.parse(localStorage.getItem('hilight-book-languages') ?? '[]') as { book: string }[];
    expect(list).toHaveLength(200);
    expect(list.filter((e) => e.book.startsWith('device'))).toHaveLength(150);
  });

  const positions = () => JSON.parse(localStorage.getItem('hilight-book-positions') ?? 'null') as unknown;

  it('merges the place each book was left: a restored place wins for the same book, others stay', async () => {
    localStorage.setItem(
      'hilight-book-positions',
      JSON.stringify([
        { book: 'A', sectionIndex: 1, scrollFraction: 0.5 },
        { book: 'B', sectionIndex: 2, scrollFraction: 0 },
      ]),
    );
    const summary = await restoreBackup(
      backupWith({
        bookPositions: [
          { book: 'B', sectionIndex: 9, scrollFraction: 0.75 },
          { book: 'C', sectionIndex: 0, scrollFraction: 1 },
        ],
      }),
    );
    expect(positions()).toEqual([
      { book: 'A', sectionIndex: 1, scrollFraction: 0.5 },
      { book: 'B', sectionIndex: 9, scrollFraction: 0.75 },
      { book: 'C', sectionIndex: 0, scrollFraction: 1 },
    ]);
    // A place in a book is not a setting, and is named apart from them (D-025).
    expect(summary.settings).toBe(0);
    expect(summary.recordNames).toEqual(['your places in books']);
  });

  it('keeps only well-formed places, the first for a book, and no more than 200', async () => {
    await restoreBackup(
      backupWith({
        bookPositions: [
          { book: 'A', sectionIndex: 1, scrollFraction: 0.5, extra: 'x' },
          { book: 'A', sectionIndex: 7, scrollFraction: 0 },
          { book: '', sectionIndex: 1, scrollFraction: 0 },
          { book: 'B', sectionIndex: -1, scrollFraction: 0 },
          { book: 'C', sectionIndex: 1.5, scrollFraction: 0 },
          { book: 'D', sectionIndex: 1, scrollFraction: 2 },
          { book: 'E', sectionIndex: 1, scrollFraction: '0.5' },
          { book: 'F', sectionIndex: '1', scrollFraction: 0.5 },
          'G',
          null,
        ],
      }),
    );
    expect(positions()).toEqual([{ book: 'A', sectionIndex: 1, scrollFraction: 0.5 }]);
    expect((await restoreBackup(backupWith({ bookPositions: { book: 'A' } }))).settings).toBe(0);

    const many = (prefix: string) => Array.from({ length: 150 }, (_, i) => ({ book: `${prefix}${i}`, sectionIndex: i, scrollFraction: 0 }));
    localStorage.setItem('hilight-book-positions', JSON.stringify(many('device')));
    await restoreBackup(backupWith({ bookPositions: many('file') }));
    const list = positions() as { book: string }[];
    expect(list).toHaveLength(200);
    expect(list.filter((e) => e.book.startsWith('device'))).toHaveLength(150);
  });
});

describe('languages in a backup', () => {
  it.each(['constructor', '__proto__', 'xx', 'no'])('drops %j as a language, a word row language or a per-language key', async (code) => {
    const summary = await restoreBackup({
      app: 'hilight',
      backup: 1,
      words: [{ language: code, word: 'x', level: 1 }],
      settings: {
        language: code,
        corrections: JSON.parse(`{"${code}": {"joins": ["a b"]}}`) as unknown,
        analysers: JSON.parse(`{"${code}": "yes"}`) as unknown,
      },
    });
    expect(summary).toMatchObject({ words: 0, corrections: 0, settings: 0 });
    expect(localStorage.getItem('hilight-lang')).toBeNull();
    expect(localStorage.getItem('hilight-corrections')).toBeNull();
    expect(localStorage.getItem('hilight-analysers')).toBeNull();
    expect(() => correctionList(code)).not.toThrow();
    expect(correctionList(code)).toEqual([]);
  });

  it('reads corrections stored under an inherited name as an entry like any other', async () => {
    localStorage.setItem('hilight-corrections', '{"constructor": {"joins": ["a b"]}, "__proto__": {"joins": ["c d"]}}');
    window.dispatchEvent(new StorageEvent('storage', { key: 'hilight-corrections', storageArea: localStorage }));
    expect(correctionList('constructor')).toEqual([{ kind: 'join', text: 'a b' }]);
    expect(correctionList('__proto__')).toEqual([{ kind: 'join', text: 'c d' }]);
    expect(correctionList('toString')).toEqual([]);
  });
});

describe('custom dictionary addresses in a backup', () => {
  it('are kept in the file but not restored, and the notice says so', async () => {
    localStorage.setItem('hilight-dict-settings', JSON.stringify({ fr: { provider: 'custom', urlTemplate: 'https://mine/{word}' } }));
    const file = await makeBackup();
    expect(file.settings.dictionaries).toEqual({ fr: { provider: 'custom', urlTemplate: 'https://mine/{word}' } });

    localStorage.clear();
    const summary = await restoreBackup({ ...file, settings: { ...file.settings, fontSize: 18 } });
    expect(localStorage.getItem('hilight-dict-settings')).toBeNull();
    expect(summary.dictionariesSkipped).toBe(true);
    expect(describeRestore(summary)).toBe('Settings changed to match the backup: text size. Your own dictionary links were not restored. To use them here, add them again in Settings.');
    expect(describeRestore({ ...summary, settings: 0, settingNames: [] })).toBe('Nothing new to add from this backup. Your own dictionary links were not restored. To use them here, add them again in Settings.');
    expect(describeRestore({ ...summary, reload: true })).toBe(
      'Settings changed to match the backup: text size. Reload the page to apply settings. Your own dictionary links were not restored. To use them here, add them again in Settings.',
    );
  });
});


const PHRASE: SavedPhrase = {
  language: 'es', id: 'no mostraba señales', text: 'no mostraba señales', words: ['no', 'mostraba', 'señales'],
  translation: 'showed no signs', sentence: 'No mostraba señales.', book: 'Libro', level: 1, saved: '2026-11-29T10:00:00.000Z',
};

describe('phrases in a backup', () => {
  beforeEach(async () => {
    await phraseStore.load('es');
    for (const p of phraseStore.list('es')) await phraseStore.remove('es', p.id);
  });

  it('make the round trip, and a word\'s status is not touched', async () => {
    await phraseStore.put({ ...PHRASE });
    await vocabulary.set('es', [{ word: 'mostraba', level: 2 }]);
    const file = JSON.parse(JSON.stringify(await makeBackup()));
    expect(file.phrases).toEqual([PHRASE]);

    await phraseStore.remove('es', PHRASE.id);
    const summary = await restoreBackup(file);
    expect(summary.phrases).toBe(1);
    expect(describeRestore(summary)).toContain('1 phrase');
    expect(phraseStore.get('es', PHRASE.id)).toEqual(PHRASE);
    expect(await saved('es')).toEqual({ mostraba: 2 });
  });

  it('merge: other saved phrases stay, and a phrase saved here keeps its own level (B3: a restore never undoes a newer mark)', async () => {
    await phraseStore.put({ ...PHRASE, level: 1, translation: null });
    await phraseStore.put({ ...PHRASE, id: 'casa blanca', text: 'casa blanca', words: ['casa', 'blanca'] });
    const summary = await restoreBackup({ app: 'hilight', backup: 1, created: '', words: [], phrases: [{ ...PHRASE, level: 2, translation: 'white house' }], settings: {} });
    expect(phraseStore.get('es', PHRASE.id)?.level).toBe(1);
    // What the phrase here lacks is filled in from the file.
    expect(phraseStore.get('es', PHRASE.id)?.translation).toBe('white house');
    expect(phraseStore.get('es', 'casa blanca')).toBeDefined();
    // The phrase was saved here already: the restore's message does not count it as added (edge paths, situations 6).
    expect(summary.phrases).toBe(0);
  });

  it('are absent from a backup made before phrases existed, which still restores', async () => {
    await phraseStore.put({ ...PHRASE });
    const summary = await restoreBackup({ app: 'hilight', backup: 1, created: '2026-11-20T00:00:00Z', words: [{ language: 'es', word: 'casa', level: 1 }], settings: {} });
    expect(summary).toMatchObject({ kind: 'backup', words: 1, phrases: 0 });
    expect(phraseStore.list('es')).toHaveLength(1);
    expect(describeRestore(summary)).not.toContain('phrase');
  });
});

describe('a backup and levels that follow dictionary forms (F1.4, F1.5)', () => {
  it('holds a word once, on its dictionary form, and restores into itself', async () => {
    const { forms } = await import('../src/phrases/forms');
    forms.learn('es', 'mostraba', 'mostrar');
    forms.learn('es', 'mostraban', 'mostrar');
    settleFormTable('es');
    await vocabulary.set('es', [{ word: 'mostraba', level: 1 }]);
    const backup = await makeBackup();
    expect(backup.words.filter((row) => row.language === 'es')).toEqual([{ language: 'es', word: 'mostrar', level: 1, changed: expect.any(Number) }]);
    await freshProfile();
    const summary = await restoreBackup(JSON.parse(JSON.stringify(backup)));
    expect(summary.words).toBe(1);
    expect(vocabulary.level('es', 'mostraban')).toBe(1);
    expect(await saved('es')).toEqual({ mostrar: 1 });
  });

  it('restores a backup made before the change: forms join under their word, counted once', async () => {
    const { forms } = await import('../src/phrases/forms');
    forms.learn('es', 'casas', 'casa');
    // No table of forms will come for Spanish here: the forms the lookups gave are final, and levels move to them.
    settleFormTable('es');
    const summary = await restoreBackup({
      app: 'hilight',
      backup: 1,
      created: '2026-11-20T10:00:00.000Z',
      words: [
        { language: 'es', word: 'casas', level: 2 },
        { language: 'es', word: 'casa', level: 1 },
        { language: 'es', word: 'perro', level: 1 },
      ],
    });
    expect(summary.words).toBe(2);
    expect(describeRestore(summary)).toContain('2 words');
    expect(await saved('es')).toEqual({ casa: 2, perro: 1 });
  });
});

describe('restoring a file can be undone', () => {
  const file = (words: { language: string; word: string; level: number; changed?: number }[]) =>
    new File([JSON.stringify({ app: 'hilight', backup: 1, created: '', words, settings: {} })], 'backup.json');

  beforeEach(async () => {
    toasts.value = [];
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
  });

  it('puts every level back as it was, and forgets the words it added', async () => {
    await restoreBackupFile(file([{ language: 'es', word: 'casa', level: 3, changed: Date.now() + 1000 }, { language: 'es', word: 'gato', level: 2 }]));
    expect(await saved('es')).toEqual({ casa: 3, perro: 2, gato: 2 });
    const toast = toasts.value.at(-1);
    expect(toast).toMatchObject({ kind: 'undo', message: 'Added from the backup: 2 words in 1 language.' });
    await toast?.undo?.();
    expect(await saved('es')).toEqual({ casa: 1, perro: 2 });
  });

  it('writes each word once, marked as the backup gave it (a book opened just after waited for a second write of them all)', async () => {
    await vocabulary.load('es');
    const written: unknown[] = [];
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...row) {
      if (this.name === 'words') written.push(row[0]);
      return put.apply(this, row);
    });
    await restoreBackupFile(file([{ language: 'es', word: 'casa', level: 3, changed: Date.now() + 1000 }, { language: 'es', word: 'gato', level: 2 }]));
    vi.restoreAllMocks();
    expect(written).toMatchObject([{ word: 'casa', level: 3, how: 'copy' }, { word: 'gato', level: 2, how: 'copy' }]);
    expect(vocabulary.how!('es', 'gato')).toBe('copy');
    expect(vocabulary.how!('es', 'perro')).toBeUndefined();
  });

  it('changes no word when the restore stops halfway', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(phraseStore, 'importRows').mockRejectedValueOnce(new Error('the disk is full'));
    await restoreBackupFile(file([{ language: 'es', word: 'casa', level: 3, changed: Date.now() + 1000 }, { language: 'es', word: 'gato', level: 2 }]));
    expect(await saved('es')).toEqual({ casa: 1, perro: 2 });
    expect(toasts.value.at(-1)).toMatchObject({ kind: 'error', message: 'Could not restore that file. Your word levels are as they were, but phrases, notes or books from it may have been added. Try again, or choose another backup.' });
    vi.restoreAllMocks();
  });

  it('offers no undo when no word changed', async () => {
    await restoreBackupFile(file([{ language: 'es', word: 'casa', level: 1 }]));
    expect(toasts.value.at(-1)?.kind).toBe('notice');
  });
});

describe('a sealed backup (counts and a hash)', () => {
  const sealedText = async () => JSON.stringify(await sealBackup(await makeBackup()));
  const asFile = (text: string) => new File([text], 'hilight-backup.json', { type: 'application/json' });

  beforeEach(async () => {
    toasts.value = [];
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }, { word: 'gato', level: 3 }]);
  });

  it('makes the round trip: saved, wiped, restored, the same words', async () => {
    const text = await sealedText();
    expect(JSON.parse(text).check).toMatchObject({ words: 3, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    await freshProfile();
    await restoreBackupFile(asFile(text));
    expect(await saved('es')).toEqual({ casa: 1, perro: 2, gato: 3 });
  });

  it('is refused with one word cut out, and nothing is restored', async () => {
    const data = JSON.parse(await sealedText());
    data.words = data.words.filter((row: { word: string }) => row.word !== 'perro');
    await freshProfile();
    await restoreBackupFile(asFile(JSON.stringify(data)));
    expect(await saved('es')).toEqual({});
    expect(toasts.value.at(-1)).toMatchObject({ kind: 'error', message: DAMAGED_BACKUP });
  });

  it('is refused with a level changed, where the counts still agree', async () => {
    const data = JSON.parse(await sealedText());
    data.words[0].level = 4;
    await freshProfile();
    await restoreBackupFile(asFile(JSON.stringify(data)));
    expect(await saved('es')).toEqual({});
    expect(toasts.value.at(-1)).toMatchObject({ kind: 'error', message: DAMAGED_BACKUP });
  });

  it('still restores a file made before the seal', async () => {
    const data = JSON.parse(await sealedText());
    delete data.check;
    await freshProfile();
    await restoreBackupFile(asFile(JSON.stringify(data)));
    expect(await saved('es')).toEqual({ casa: 1, perro: 2, gato: 3 });
  });
});

describe('Replace (B3, D-028)', () => {
  it('changes one language\'s words and leaves this device\'s settings as they are', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    const before = fontSize.value;
    await restoreBackup(
      { app: 'hilight', backup: 1, created: '2026-12-01T00:00:00Z', words: [{ language: 'es', word: 'perro', level: 2, changed: Date.parse('2026-12-01') }], settings: { language: 'es', fontSize: before + 4 } },
      { kind: 'replace', language: 'es' },
    );
    expect(vocabulary.level('es', 'perro')).toBe(2);
    expect(fontSize.value).toBe(before);
  });
});

describe('restoreMessage (nightly clutter review, 16 Dec)', () => {
  const base = { kind: 'backup' as const, words: 0, languages: 0, phrases: 0, lookups: 0, practice: 0, corrections: 0, settings: 0, kept: 0, reload: false, dictionariesSkipped: false };

  it('says a long restore in short, with the whole account as its detail', () => {
    const summary = { ...base, words: 4000, languages: 1, phrases: 120, notes: 150, books: 1, lookups: 1869, practice: 1204, settings: 2, settingNames: ['text size', 'colours'] };
    expect(restoreMessage(summary)).toEqual({ message: 'Added from the backup: 4,000 words.', detail: describeRestore(summary) });
  });

  it('keeps the reload in the short form, and a short account whole', () => {
    const reload = { ...base, words: 2, languages: 1, phrases: 3, settings: 1, settingNames: ['text size'], reload: true };
    expect(restoreMessage(reload).message).toBe('Added from the backup: 2 words. Reload the page to apply settings.');
    expect(restoreMessage({ ...base, words: 1, languages: 1 })).toEqual({ message: 'Added from the backup: 1 word in 1 language.' });
    expect(restoreMessage(base)).toEqual({ message: 'Nothing new to add from this backup.' });
  });
});

describe('Replace is about one language\'s words (D-028, D-057)', () => {
  it('leaves phrases, notes, practice records, books, places and settings as they are', async () => {
    await phraseStore.load('es');
    for (const p of phraseStore.list('es')) await phraseStore.remove('es', p.id);
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    const theme0 = theme.value;
    const summary = await restoreBackup(
      {
        app: 'hilight',
        backup: 1,
        created: '2026-12-01T00:00:00Z',
        words: [{ language: 'es', word: 'perro', level: 2, changed: Date.parse('2026-12-01') }],
        phrases: [PHRASE],
        notes: [{ language: 'es', word: 'perro', note: 'a dog' }],
        practice: { es: { perro: { seen: 3, right: 2, reviewedAt: Date.parse('2026-12-01') } } },
        settings: { theme: 'sepia', bookPositions: [{ book: 'Libro', sectionIndex: 4, scrollFraction: 0.5 }] },
      },
      { kind: 'replace', language: 'es' },
    );
    expect(vocabulary.level('es', 'perro')).toBe(2);
    expect(phraseStore.get('es', PHRASE.id)).toBeUndefined();
    expect(storedRecords(PRACTICE_KEY)).toEqual({});
    expect(localStorage.getItem('hilight-book-positions')).toBeNull();
    expect(theme.value).toBe(theme0);
    expect(summary).toMatchObject({ phrases: 0, notes: 0, practice: 0, lookups: 0, settings: 0 });
    expect(describeRestore(summary)).toBe('Your Spanish words now match the backup. You can undo this under Recent changes.');
  });
});

describe('after a restore, places and reading are named apart from settings (D-025)', () => {
  const base = { kind: 'backup' as const, words: 0, languages: 0, phrases: 0, lookups: 0, practice: 0, corrections: 0, settings: 0, kept: 0, reload: false, dictionariesSkipped: false };

  it('says places in books and the chapters read before the settings', () => {
    const summary = { ...base, settings: 1, settingNames: ['text size'], recordNames: ['your places in books', 'the chapters you have read'] };
    expect(describeRestore(summary)).toBe('Your places in books and the chapters you have read were restored from the backup. Settings changed to match the backup: text size.');
  });

  it('names both bottom bar settings, each once', async () => {
    localStorage.setItem('hilight-bottom-bar', 'pages-left');
    localStorage.setItem('hilight-top-strip', 'show');
    const summary = await restoreBackup({ app: 'hilight', backup: 1, words: [], settings: { bottomBar: 'chapter-of', topStrip: 'hide' } });
    expect(summary.settingNames).toEqual(['the bottom bar', 'how much of the book you know in the bottom bar']);
  });

  it('counts a place in a book as restored, not as a setting', async () => {
    const summary = await restoreBackup({ app: 'hilight', backup: 1, words: [], settings: { bookPositions: [{ book: 'Libro', sectionIndex: 2, scrollFraction: 0 }] } });
    expect(summary.settingNames).toEqual([]);
    expect(describeRestore(summary)).toBe('Your places in books were restored from the backup.');
  });
});

describe('Add says which settings it changes, before anything changes (D-054)', () => {
  it('lists only the settings whose value differs here', async () => {
    localStorage.setItem('hilight-text-size', '20');
    localStorage.setItem('hilight-theme', 'sepia');
    const file = { app: 'hilight', backup: 1, words: [], settings: { fontSize: 20, theme: 'dark', lineSpacing: 'loose', bookPositions: [{ book: 'B', sectionIndex: 1, scrollFraction: 0 }] } };
    expect(settingsThatChange(file)).toEqual(['line spacing', 'colours']);
    expect((await previewCopy(file)).settingsChange).toEqual(['line spacing', 'colours']);
    // The preview changed nothing.
    expect(localStorage.getItem('hilight-theme')).toBe('sepia');
  });

  it('lists the levels when the old switch for Unknown words in the file changes how they look', async () => {
    levels.value = withUnknownMark(levels.value, false);
    expect(settingsThatChange({ app: 'hilight', backup: 1, words: [], settings: { markUnknown: 'on' } })).toEqual(['levels and how they look']);
    levels.value = withUnknownMark(levels.value, true);
    expect(settingsThatChange({ app: 'hilight', backup: 1, words: [], settings: { markUnknown: 'on' } })).toEqual([]);
  });

  it('changes none of them when the reader keeps theirs', async () => {
    levels.value = withUnknownMark(levels.value, false);
    localStorage.setItem('hilight-analysers', '{"ko":"no","ja":"yes"}');
    const file = { app: 'hilight', backup: 1, words: [{ language: 'es', word: 'mesa', level: 2 }], settings: { markUnknown: 'on', analysers: { ko: 'yes' }, theme: 'dark' } };
    const here = { ...localStorage };
    const summary = await restoreBackup(file, { kind: 'add', keepSettings: true });
    expect(summary).toMatchObject({ words: 1, settings: 0 });
    expect(localStorage.getItem('hilight-analysers')).toBe('{"ko":"no","ja":"yes"}');
    expect(localStorage.getItem('hilight-theme')).toBe(here['hilight-theme'] ?? null);
    expect(markUnknown.value).toBe(false);
  });

  it('lists none for a word list, or for a backup with this device\'s settings', async () => {
    localStorage.setItem('hilight-theme', 'sepia');
    expect(settingsThatChange([{ language: 'es', word: 'casa', level: 1 }])).toEqual([]);
    expect((await previewCopy({ app: 'hilight', backup: 1, words: [], settings: { theme: 'sepia' } })).settingsChange).toBeUndefined();
  });
});

describe("a restore's plan counts words as Vocabulary will (walk of 21 Dec 2026)", () => {
  it('counts a form here and its dictionary form in the copy as one word', async () => {
    const { setFormTable } = await import('../src/forms/registry');
    const { parseFormTable } = await import('../src/forms/table');
    const { SPANISH } = await import('./fixtures/form-tables');
    setFormTable('es', parseFormTable(SPANISH));
    try {
      await vocabulary.load('es');
      await vocabulary.set('es', [{ word: 'comiendo', level: 2 }], { exact: true });
      const file = { app: 'hilight', backup: 1, words: [{ language: 'es', word: 'comer', level: 2 }, { language: 'es', word: 'casa', level: 2 }] };
      const [plan] = (await previewCopy(file)).languages;
      expect(plan?.added).toBe(1);
      expect(plan?.knownAfter).toBe((plan?.knownBefore ?? 0) + 1);
    } finally {
      setFormTable('es', null);
    }
  });
});
