/**
 * Every setting a backup holds comes back (code health week, 23 Dec 2026, before backup.ts is split up): each has a
 * value here that a new device does not have, the whole file is restored on an empty device, and a backup made there
 * holds the same. backup-every-key.test.ts checks that every stored name is in a backup or left out on purpose; this
 * checks that none of those in it is lost on the way. A setting added to backups needs a value here.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { BACKED_UP_SETTINGS, makeBackup, restoreBackup } from '../src/app/backup';
import { DEFAULT_LEVELS } from '../src/levels/config';

const BOOK = 'Cuentos\nAutora';

/** A sound value for each setting, none of them what a new device starts with. */
const CHOSEN: Record<string, unknown> = {
  corrections: { es: { joins: ['casa blanca'], splits: [], forms: [], names: ['Marta'] } },
  bookLanguages: [{ book: BOOK, language: 'es' }],
  bookDirections: { [BOOK]: 'across' },
  bookPositions: [{ book: BOOK, sectionIndex: 3, scrollFraction: 0.25, textOffset: 120, lineShift: 0.4, edition: 'e1', sentence: 'Llegó la noche.', chapter: 'Capítulo 3' }],
  bookReading: { [BOOK]: { read: ['0', '0/2'], finished: true } },
  diary: [{ id: 's1', language: 'es', book: BOOK, title: 'Cuentos', start: 1_000, end: 2_000, startSection: 0, endSection: 1, words: [{ word: 'casa', looked: true }] }],
  sortFirstShown: ['es'],
  readAs: { es: { aguanta: 'aguantar' } },
  shownForms: { ar: { كتب: 'كَتَبَ' } },
  notForMe: { es: ['quizás'] },
  quickMarks: { es: [{ word: 'casa', level: 1, book: BOOK, section: 0, sentence: 'La casa era grande.', at: 1_000 }] },
  wordLists: { es: [{ id: 'l1', name: 'Kitchen', items: ['olla', 'sartén'], at: 1_000 }] },
  levelsKeptShown: { es: '1' },
  practiceSessions: { es: [{ id: 'p1', words: { level: 1 }, first: 'newest', size: 12 }] },
  analysers: { ja: 'no' },
  visitCount: { off: true },
  fontSize: 24,
  lineSpacing: 'loose',
  justify: 'on',
  // The older switch for the Unknown level's mark: a backup from today agrees with its levels, which say the same below.
  markUnknown: 'off',
  levels: DEFAULT_LEVELS.map((level) => (level.id === 0 ? { ...level, style: 'none' } : level.id === 1 ? { ...level, name: 'New to me' } : level)),
  theme: 'sepia',
  fetchAhead: 'off',
  wordModeAllWords: 'on',
  wordModeMoveOn: 'off',
  wordSheetDefinition: 'tap',
  readingHand: 'left',
  levelNames: 'names-chosen',
  practiceStartSteps: { '1': 'off' },
  practicePhrases: 'off',
  practiceMovesLevels: 'off',
  newWordsADay: '0',
  newWordsPauseAbove: 'never',
  showLastLookup: 'off',
  wordParts: 'off',
  showHanja: 'yes',
  bottomBar: 'chapter-of',
  bottomBarKnown: 'show',
  topStrip: 'hide',
  coverLearning: 'on',
  strongerMarks: 'on',
  tapChangesLevel: 'off',
  wordForms: { es: 'off' },
  sensePicks: { 'es\u0000banco': 'bench' },
  bookTitles: { [BOOK]: 'My stories' },
  formsLeft: { es: ['casas'] },
  sortedByHand: { es: ['gato'] },
  sounds: 'on',
  vibration: 'off',
  readAloud: 'on',
  listenVoice: 'hilight',
  chineseVariant: 'cn',
  chineseReadings: 'both',
  defaultBookLanguage: 'fr',
  touchGestures: 'ring',
  practiceSize: '20',
  sortSize: '12',
  readPastKnown: 'on',
  backupReminder: 'off',
  backupNotes: 'off',
  backupTimes: 'on',
  language: 'es',
  learningLanguage: 'es',
};

/** Not put back as they are, each for a reason tested elsewhere. */
const NOT_AS_THEY_ARE: Record<string, string> = {
  dictionaries: 'in the file, never restored from it (backup.test.ts)',
  wordsMovedToPack: 'taken in with the words it is about (marked-without-pack.test.ts)',
  markedWithoutPack: 'taken in with the words it is about (marked-without-pack.test.ts)',
  bothJapanesePacks: 'read again with the Japanese words (both-japanese-packs.test.ts)',
};

const file = (settings: Record<string, unknown>) => ({ app: 'hilight', backup: 1, created: '', words: [], phrases: [], settings });

beforeEach(() => {
  localStorage.clear();
});

describe('every setting in a backup', () => {
  it('has a value in this test, or a reason not to', () => {
    const named = [...Object.keys(CHOSEN), ...Object.keys(NOT_AS_THEY_ARE)];
    expect([...BACKED_UP_SETTINGS].sort()).toEqual(named.sort());
  });

  it('is one a new device does not have, so that the next test proves it was restored', async () => {
    const { settings } = JSON.parse(JSON.stringify(await makeBackup())) as { settings: Record<string, unknown> };
    const already = Object.keys(CHOSEN).filter((name) => name in settings && name !== 'backupTimes' && JSON.stringify(settings[name]) === JSON.stringify(CHOSEN[name]));
    expect(already).toEqual([]);
  });

  it('is in the next backup made on the device it was restored to, with the same value', async () => {
    await restoreBackup(file(CHOSEN));
    const { settings } = JSON.parse(JSON.stringify(await makeBackup())) as { settings: Record<string, unknown> };
    for (const [name, value] of Object.entries(CHOSEN)) expect.soft({ [name]: settings[name] }).toEqual({ [name]: value });
  });

  it('is kept when the same backup is added a second time', async () => {
    await restoreBackup(file(CHOSEN));
    const once = (await makeBackup()).settings;
    await restoreBackup(file(CHOSEN));
    expect((await makeBackup()).settings).toEqual(once);
  });
});
