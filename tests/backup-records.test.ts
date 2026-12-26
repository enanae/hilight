import { PRACTICE_KEY, storedRecords } from '../src/practice/store';
import { beforeEach, describe, expect, it } from 'vitest';
import { describeRestore, makeBackup, restoreBackup } from '../src/app/backup';
import { vocabulary } from '../src/vocab/vocabulary';
import { moveAfterMark, stopAtKnown } from '../src/app/word-mode';
import { chosenStartSteps, practicePhrases } from '../src/practice/settings';

beforeEach(async () => {
  await vocabulary.load('es');
  await vocabulary.set('es', vocabulary.saved('es').map((w) => ({ word: w.word, level: 0 })));
  localStorage.clear();
});

describe('word-by-word and practice settings in a backup', () => {
  const file = (settings: Record<string, unknown>) => ({ app: 'hilight', backup: 1, words: [], settings });

  it('make the round trip and are shown on the open page', async () => {
    localStorage.setItem('hilight-word-mode-all-words', 'on');
    localStorage.setItem('hilight-word-mode-move-on', 'on');
    localStorage.setItem('hilight-practice-start-steps', JSON.stringify({ '1': 1, '3': 'off' }));
    const made = JSON.parse(JSON.stringify(await makeBackup())) as { settings: Record<string, unknown> };
    expect(made.settings).toMatchObject({ wordModeAllWords: 'on', wordModeMoveOn: 'on', practiceStartSteps: { '1': 1, '3': 'off' } });

    localStorage.clear();
    stopAtKnown.value = false;
    moveAfterMark.value = false;
    chosenStartSteps.value = {};
    localStorage.clear();
    const summary = await restoreBackup(made);
    expect(summary.settings).toBe(3);
    expect(stopAtKnown.value).toBe(true);
    expect(moveAfterMark.value).toBe(true);
    expect(chosenStartSteps.value).toEqual({ '1': 1, '3': 'off' });
    expect(localStorage.getItem('hilight-word-mode-all-words')).toBe('on');
  });

  it('drop values they do not take, and the practice settings of older versions', async () => {
    const summary = await restoreBackup(
      file({ wordModeAllWords: 'maybe', wordModeMoveOn: 1, practiceDirection: 'mixed', practiceCards: 30, practiceSentence: 'off', practiceSetsLevel: 'on', practiceStartSteps: { '2': 1, '9': 0 } }),
    );
    expect(summary.settings).toBe(0);
    expect(localStorage.getItem('hilight-word-mode-all-words')).toBeNull();
    expect(localStorage.getItem('hilight-practice-cards')).toBeNull();
  });

  it('read saved phrases "after the words" from an older backup as mixed in', async () => {
    practicePhrases.value = 'off';
    const summary = await restoreBackup(file({ practicePhrases: 'after' }));
    expect(summary.settings).toBe(1);
    expect(practicePhrases.value).toBe('mixed');
  });
});

describe('last lookups in a backup', () => {
  const key = 'hilight-encounters';
  const seen = (at: number, sentence = 'La casa.') => ({ sentence, book: 'Libro', at });
  const read = () => JSON.parse(localStorage.getItem(key) ?? 'null') as Record<string, Record<string, ReturnType<typeof seen>>>;
  const file = (lookups: unknown) => ({ app: 'hilight', backup: 1, words: [], lookups, settings: {} });

  it('make the round trip', async () => {
    localStorage.setItem(key, JSON.stringify({ es: { casa: seen(100) }, ko: { 학교: seen(200, '학교에 갔다.') } }));
    const made = JSON.parse(JSON.stringify(await makeBackup())) as { lookups: unknown };
    expect(made.lookups).toEqual({ es: { casa: seen(100) }, ko: { 학교: seen(200, '학교에 갔다.') } });

    localStorage.clear();
    const summary = await restoreBackup(made);
    expect(summary.lookups).toBe(2);
    expect(read()).toEqual({ es: { casa: seen(100) }, ko: { 학교: seen(200, '학교에 갔다.') } });
    expect(describeRestore(summary)).toBe('Added from the backup: 2 lookups.');
  });

  it('keep the definition the word panel showed, and only that', async () => {
    const met = { ...seen(100), definition: 'house', guessed: true, earlierDefinition: 'home' };
    await restoreBackup(file({ es: { casa: met, luna: { ...seen(100), definition: 5, guessed: 'yes', earlierDefinition: '' } } }));
    expect(read()).toEqual({ es: { casa: met, luna: seen(100) } });
    const made = JSON.parse(JSON.stringify(await makeBackup())) as { lookups: { es: object } };
    expect(made.lookups.es).toEqual({ casa: met, luna: seen(100) });
  });

  it('merge word by word: the later lookup stays, other words are kept, other languages are left alone', async () => {
    localStorage.setItem(key, JSON.stringify({ es: { casa: seen(500, 'mine'), luna: seen(10) }, xx: { word: seen(1) } }));
    const summary = await restoreBackup(
      file({ es: { casa: seen(400, 'older'), perro: seen(50), luna: seen(20, 'newer') }, fr: { chat: seen(5) } }),
    );
    // Counted as added: the words with no lookup here (perro, chat), not luna, whose lookup here was only older.
    expect(summary.lookups).toBe(2);
    expect(read()).toEqual({
      es: { casa: seen(500, 'mine'), luna: seen(20, 'newer'), perro: seen(50) },
      xx: { word: seen(1) },
      fr: { chat: seen(5) },
    });
  });

  it('keep the newest 1,000 words of a language and drop what is malformed', async () => {
    const many = Object.fromEntries(Array.from({ length: 1005 }, (_, i) => [`w${i}`, seen(i)]));
    await restoreBackup(file({ es: { ...many, bad: { sentence: 1 }, '': seen(9) }, nope: { a: seen(1) }, constructor: 5 }));
    const stored = read();
    expect(Object.keys(stored)).toEqual(['es']);
    const words = Object.keys(stored.es!);
    expect(words).toHaveLength(1000);
    expect(words).not.toContain('w4');
    expect(words).toContain('w1004');
  });

  it('are absent from an older backup, which still restores', async () => {
    localStorage.setItem(key, JSON.stringify({ es: { casa: seen(1) } }));
    const summary = await restoreBackup({ app: 'hilight', backup: 1, words: [{ language: 'es', word: 'a', level: 1 }], settings: {} });
    expect(summary).toMatchObject({ words: 1, lookups: 0, practice: 0 });
    expect(read()).toEqual({ es: { casa: seen(1) } });
    expect(describeRestore(summary)).toBe('Added from the backup: 1 word in 1 language.');
  });
});

describe('practice records in a backup', () => {
  const key = PRACTICE_KEY;
  const DAY = 24 * 60 * 60 * 1000;
  /** A record of a correct answer given at `answeredAt`, which put the word in box 1 (due a day later). */
  const box1 = (answeredAt: number) => ({ box: 1, due: answeredAt + DAY });
  const read = () => storedRecords(key);
  const file = (practice: unknown) => ({ app: 'hilight', backup: 1, words: [], practice, settings: {} });

  it('make the round trip', async () => {
    const records = { es: { casa: { box: 2, due: 9 * DAY }, perro: { box: 0, due: 5, missed: true } } };
    localStorage.setItem(key, JSON.stringify(records));
    const made = JSON.parse(JSON.stringify(await makeBackup())) as { practice: unknown };
    expect(made.practice).toEqual(records);
    localStorage.clear();
    const summary = await restoreBackup(made);
    expect(summary.practice).toBe(2);
    expect(read()).toEqual(records);
    expect(describeRestore(summary)).toBe('Added from the backup: 2 practice records.');
  });

  it('merge: the more recent review of a card wins, whichever side it is on', async () => {
    localStorage.setItem(
      key,
      JSON.stringify({
        es: {
          casa: box1(5 * DAY), // reviewed on day 5 here
          luna: box1(2 * DAY), // day 2 here
          gato: { box: 3, due: 40 * DAY }, // box 3: reviewed on day 40 - 7 = 33
          sol: box1(8 * DAY),
        },
      }),
    );
    const summary = await restoreBackup(
      file({
        es: {
          casa: { box: 0, due: 3 * DAY, missed: true }, // missed on day 3: older, loses
          luna: { box: 2, due: 10 * DAY }, // box 2: day 7, newer, wins
          gato: { box: 1, due: 35 * DAY }, // day 34, newer than 33, wins
          sol: box1(8 * DAY), // the same review: the device keeps its own
          pez: box1(1),
        },
        fr: { chat: { box: 0, due: 7 } },
      }),
    );
    expect(summary.practice).toBe(4);
    expect(read()).toEqual({
      es: {
        casa: box1(5 * DAY),
        luna: { box: 2, due: 10 * DAY },
        gato: { box: 1, due: 35 * DAY },
        sol: box1(8 * DAY),
        pez: box1(1),
      },
      fr: { chat: { box: 0, due: 7 } },
    });
  });

  it('drop records that are not valid, and leave the device alone when none is newer', async () => {
    localStorage.setItem(key, JSON.stringify({ es: { casa: box1(DAY) } }));
    const summary = await restoreBackup(file({ es: { casa: box1(0), bad: { box: 9, due: 1 }, worse: 'x' }, xx: { a: { box: 0, due: 1 } } }));
    expect(summary.practice).toBe(0);
    expect(read()).toEqual({ es: { casa: box1(DAY) } });
  });

  it('are absent from an older backup, which still restores', async () => {
    const summary = await restoreBackup({ app: 'hilight', backup: 1, created: '2026-01-01', words: [], phrases: [], settings: { fontSize: 18 } });
    expect(summary).toMatchObject({ practice: 0, lookups: 0, settings: 1 });
    expect(read()).toEqual({});
    expect(describeRestore(summary)).toBe('Settings changed to match the backup: text size.');
  });
});
