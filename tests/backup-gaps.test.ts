// What a backup gained after the first version: the practice records of saved phrases and four settings. A round trip keeps them, an older file still restores, and a restore merges as the nearest category does.
import { beforeEach, describe, expect, it } from 'vitest';
import { makeBackup, restoreBackup } from '../src/app/backup';
import { formTablesOff, FORM_TABLES_KEY } from '../src/app/form-tables';
import { clickChangesLevel, TAP_CHANGES_LEVEL_KEY } from '../src/app/level-ring';
import { showLastSeen } from '../src/app/state';
import { PHRASE_PRACTICE_KEY, PRACTICE_KEY, storedRecords } from '../src/practice/store';
import { PRACTICE_PHRASES_KEY, practicePhrases } from '../src/practice/settings';
import { DAY_MS, INTERVAL_DAYS } from '../src/practice/schedule';

/** A record last reviewed `when`: a correct answer is due one box-interval later. */
const reviewed = (box: number, when: number) => ({ box, due: when + INTERVAL_DAYS[box - 1]! * DAY_MS });
const T = Date.UTC(2026, 10, 1);
const file = (extra: Record<string, unknown>) => ({ app: 'hilight', backup: 1, created: '', words: [], phrases: [], ...extra });

beforeEach(() => {
  localStorage.clear();
  practicePhrases.value = 'off';
  showLastSeen.value = true;
  clickChangesLevel.value = true;
  formTablesOff.value = {};
});

describe('practice records of saved phrases in a backup', () => {
  it('round trip', async () => {
    const records = { es: { 'dar igual': reviewed(2, T) }, fr: { 'a b': { box: 0, due: T, missed: true as const } } };
    localStorage.setItem(PHRASE_PRACTICE_KEY, JSON.stringify(records));
    const made = JSON.parse(JSON.stringify(await makeBackup()));
    expect(made.phrasePractice).toEqual(records);
    localStorage.clear();
    const summary = await restoreBackup(made);
    expect(storedRecords(PHRASE_PRACTICE_KEY)).toEqual(records);
    expect(summary.practice).toBe(2);
  });

  it('an older file has none of it and still restores; nothing on the device is touched', async () => {
    localStorage.setItem(PHRASE_PRACTICE_KEY, JSON.stringify({ es: { 'dar igual': reviewed(1, T) } }));
    const summary = await restoreBackup(file({ practice: { es: { casa: reviewed(1, T) } } }));
    expect(storedRecords(PHRASE_PRACTICE_KEY)).toEqual({ es: { 'dar igual': reviewed(1, T) } });
    expect(summary.practice).toBe(1);
  });

  it('merges phrase by phrase, the later review staying, and keeps the word records apart', async () => {
    localStorage.setItem(PHRASE_PRACTICE_KEY, JSON.stringify({ es: { a: reviewed(1, T + 5 * DAY_MS), b: reviewed(1, T) } }));
    localStorage.setItem(PRACTICE_KEY, JSON.stringify({ es: { a: reviewed(1, T) } }));
    const summary = await restoreBackup(
      file({ phrasePractice: { es: { a: reviewed(2, T), b: reviewed(3, T + DAY_MS), c: reviewed(1, T) }, xx: { d: reviewed(1, T) }, fr: { '': reviewed(1, T), e: { box: 9 } } } }),
    );
    expect(storedRecords(PHRASE_PRACTICE_KEY)).toEqual({ es: { a: reviewed(1, T + 5 * DAY_MS), b: reviewed(3, T + DAY_MS), c: reviewed(1, T) } });
    expect(storedRecords(PRACTICE_KEY)).toEqual({ es: { a: reviewed(1, T) } });
    expect(summary.practice).toBe(2);
  });
});

describe('settings added to the backup', () => {
  it('round trip: phrases in practice, show last lookup, tap changes level, word forms', async () => {
    practicePhrases.value = 'mixed';
    showLastSeen.value = false;
    clickChangesLevel.value = false;
    localStorage.setItem(FORM_TABLES_KEY, JSON.stringify({ es: 'off' }));
    const made = JSON.parse(JSON.stringify(await makeBackup()));
    expect(made.settings).toMatchObject({ practicePhrases: 'mixed', showLastLookup: 'off', tapChangesLevel: 'off', wordForms: { es: 'off' } });

    localStorage.clear();
    practicePhrases.value = 'off';
    showLastSeen.value = true;
    clickChangesLevel.value = true;
    formTablesOff.value = {};
    const summary = await restoreBackup(made);
    expect(practicePhrases.value).toBe('mixed');
    expect(showLastSeen.value).toBe(false);
    expect(clickChangesLevel.value).toBe(false);
    expect(formTablesOff.value).toEqual({ es: true });
    expect(localStorage.getItem(PRACTICE_PHRASES_KEY)).toBe('mixed');
    expect(localStorage.getItem('hilight-last-seen')).toBe('off');
    expect(localStorage.getItem(TAP_CHANGES_LEVEL_KEY)).toBe('off');
    expect(JSON.parse(localStorage.getItem(FORM_TABLES_KEY)!)).toEqual({ es: 'off' });
    expect(summary.settings).toBeGreaterThanOrEqual(4);
    expect(summary.reload).toBe(true);
  });

  it('an older file has none of them: the device keeps its own', async () => {
    practicePhrases.value = 'off';
    clickChangesLevel.value = false;
    localStorage.setItem(PRACTICE_PHRASES_KEY, 'off');
    localStorage.setItem(TAP_CHANGES_LEVEL_KEY, 'off');
    await restoreBackup(file({ settings: { theme: 'dark' } }));
    expect(practicePhrases.value).toBe('off');
    expect(clickChangesLevel.value).toBe(false);
    expect(localStorage.getItem(PRACTICE_PHRASES_KEY)).toBe('off');
  });

  it('values that are not valid are dropped', async () => {
    const summary = await restoreBackup(
      file({ settings: { practicePhrases: 'sometimes', showLastLookup: 1, tapChangesLevel: 'maybe', wordForms: { es: 'on', '': 'off', 'toolong': 'off' } } }),
    );
    expect(summary.settings).toBe(0);
    expect(practicePhrases.value).toBe('off');
    expect(localStorage.getItem(FORM_TABLES_KEY)).toBeNull();
  });

  it('word forms merge by language: a language the file turns off is turned off, the others stay as they are on this device', async () => {
    localStorage.setItem(FORM_TABLES_KEY, JSON.stringify({ fr: 'off' }));
    formTablesOff.value = { fr: true };
    await restoreBackup(file({ settings: { wordForms: { es: 'off' } } }));
    expect(JSON.parse(localStorage.getItem(FORM_TABLES_KEY)!)).toEqual({ fr: 'off', es: 'off' });
    expect(formTablesOff.value).toEqual({ fr: true, es: true });
  });

  it('a device with every table on writes no word forms setting', async () => {
    const made = await makeBackup();
    expect(made.settings.wordForms).toBeUndefined();
  });
});
