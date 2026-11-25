import { beforeEach, describe, expect, it } from 'vitest';
import { BackupError, describeRestore, makeBackup, restoreBackup } from '../src/app/backup';
import { corrections } from '../src/app/corrections';
import { fontSize, language, verticalText } from '../src/app/state';
import { putLemmas } from '../src/vocab/db';
import { vocabulary } from '../src/vocab/vocabulary';

const CORRECTIONS = {
  es: { joins: ['casa blanca'], splits: [], forms: [{ printed: 'casas', form: 'casa' }], names: ['Albus'] },
  ko: { joins: [], splits: [{ text: '대학생이', parts: ['대학생', '이'] }], forms: [] },
};

/** Forget every saved word and every stored setting, as a fresh browser profile has them. */
async function freshProfile(): Promise<void> {
  for (const lang of ['es', 'fr', 'ko']) {
    await vocabulary.set(lang, vocabulary.saved(lang).map((w) => ({ word: w.word, level: 0 })));
  }
  localStorage.clear();
  fontSize.value = 16;
  verticalText.value = 'off';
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
    localStorage.setItem('hilight-font-size', '20');
    localStorage.setItem('hilight-vertical', 'book');
    localStorage.setItem('hilight-lang', 'fr');

    const backup = await makeBackup();
    expect(backup.app).toBe('hilight');
    expect(backup.backup).toBe(1);
    expect(new Date(backup.created).getTime()).not.toBeNaN();
    expect([...backup.words].sort((a, b) => a.word.localeCompare(b.word))).toEqual([
      { language: 'es', word: 'casa', level: 1 },
      { language: 'fr', word: 'chat', level: 2 },
      { language: 'es', word: 'perro', level: 2 },
    ]);
    expect(Object.keys(backup.settings).sort()).toEqual(
      ['analysers', 'bookLanguages', 'corrections', 'dictionaries', 'fontSize', 'language', 'verticalText'],
    );
    expect(backup.settings.corrections).toEqual(CORRECTIONS);
  });

  it('leaves out the state of this device', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    await putLemmas('es', new Map([['casas', 'casa']]));
    localStorage.setItem('hilight-analyser-timings', JSON.stringify({ ja: { downloadMs: 1, startMs: 2, cached: true } }));
    localStorage.setItem('hilight-analysers-converted', JSON.stringify(['es']));
    localStorage.setItem('hilight-deleted-definition-sources', JSON.stringify(['old']));
    localStorage.setItem('hilight-ref-split', '0.600');

    const text = JSON.stringify(await makeBackup());
    for (const left of ['timings', 'converted', 'deleted-definition', 'ref-split', 'casas', 'rules', 'downloadMs']) {
      expect(text).not.toContain(left);
    }
    expect(JSON.parse(text).settings).toEqual({});
  });

  it('restores the same words, corrections and settings on a fresh profile', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'perro', level: 2 }]);
    await vocabulary.set('ko', [{ word: '대학생', level: 2 }]);
    localStorage.setItem('hilight-corrections', JSON.stringify(CORRECTIONS));
    localStorage.setItem('hilight-analysers', JSON.stringify({ es: 'yes' }));
    localStorage.setItem('hilight-font-size', '20');
    localStorage.setItem('hilight-vertical', 'book');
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
    expect(verticalText.value).toBe('book');
    expect(localStorage.getItem('hilight-lang')).toBe('ko');

    expect(summary).toMatchObject({ kind: 'backup', words: 3, languages: 2, corrections: 4, reload: true });
    expect(describeRestore(summary)).toBe('Restored 3 words in 2 languages, 4 corrections and your settings. Reload to apply the settings.');
    // A second backup of the restored profile holds the same.
    const after = await makeBackup();
    expect({ ...after, created: '' }).toEqual({ ...before, created: '' });
  });

  it('merges words: a restored level replaces the stored one, other words stay', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'luna', level: 2 }]);
    await restoreBackup({ app: 'hilight', backup: 1, created: '', words: [{ language: 'es', word: 'casa', level: 2 }], settings: {} });
    expect(await saved('es')).toEqual({ casa: 2, luna: 2 });
  });

  it('asks for no reload when the language is the one open', async () => {
    const summary = await restoreBackup({ app: 'hilight', backup: 1, words: [], settings: { language: language.value, fontSize: 18 } });
    expect(summary.reload).toBe(false);
    expect(describeRestore(summary)).toBe('Restored your settings');
  });

  it('drops garbage inside a valid backup and restores the rest', async () => {
    const summary = await restoreBackup({
      app: 'hilight',
      backup: 1,
      words: [
        { language: 'es', word: 'casa', level: 1 },
        { language: 'es', word: 'mal', level: 3 },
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
        verticalText: 'sideways',
        unknownSetting: 1,
      },
      extra: true,
    });
    expect(await saved('es')).toEqual({ casa: 1 });
    expect(summary).toMatchObject({ words: 1, corrections: 0, settings: 3 });
    expect(JSON.parse(localStorage.getItem('hilight-analysers') ?? 'null')).toEqual({ fr: 'yes' });
    expect(JSON.parse(localStorage.getItem('hilight-book-languages') ?? 'null')).toEqual([{ book: 'A', language: 'es' }]);
    expect(JSON.parse(localStorage.getItem('hilight-dict-settings') ?? 'null')).toEqual({ fr: { provider: 'custom', urlTemplate: 'https://x/{word}' } });
    expect(localStorage.getItem('hilight-corrections')).toBeNull();
    expect(localStorage.getItem('hilight-font-size')).toBeNull();
    expect(localStorage.getItem('hilight-vertical')).toBeNull();
    expect(localStorage.length).toBe(3);
  });

  it('clamps a font size from a file to the allowed range', async () => {
    await restoreBackup({ app: 'hilight', backup: 1, settings: { fontSize: 400 } });
    expect(fontSize.value).toBe(24);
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
    expect(describeRestore(summary)).toBe('Imported 2 words');
    expect(await saved('fr')).toEqual({ chat: 1 });
    expect(describeRestore(await restoreBackup([]))).toBe('No words were imported');
    expect(describeRestore(await restoreBackup([{ language: 'es', word: 'a', level: 1 }]))).toBe('Imported 1 word');
  });
});

describe('a file that is not a backup', () => {
  it.each([[null], ['text'], [42], [{}], [{ app: 'other', backup: 1 }], [{ app: 'hilight' }], [{ app: 'hilight', backup: '1' }]])(
    'is refused: %j',
    async (file) => {
      await expect(restoreBackup(file)).rejects.toThrow(new BackupError('That file is not a hilight backup or word list.'));
      await expect(restoreBackup(file)).rejects.toBeInstanceOf(BackupError);
    },
  );

  it('is refused when it comes from a different version', async () => {
    await expect(restoreBackup({ app: 'hilight', backup: 2 })).rejects.toThrow('different version');
  });
});

describe('describeRestore', () => {
  it('names only what the backup held', () => {
    const base = { kind: 'backup', words: 0, languages: 0, corrections: 0, settings: 0, reload: false } as const;
    expect(describeRestore({ ...base, words: 1240, languages: 3, corrections: 14, settings: 2 })).toBe(
      'Restored 1,240 words in 3 languages, 14 corrections and your settings',
    );
    expect(describeRestore({ ...base, words: 1, languages: 1 })).toBe('Restored 1 word in 1 language');
    expect(describeRestore({ ...base, corrections: 1 })).toBe('Restored 1 correction');
    expect(describeRestore(base)).toBe('The backup held nothing to restore');
  });
});
