// R21, daniel-3: a German noun looked up was saved twice, as "Büffel" (its dictionary form, capital kept) and as
// "büffel" (the word met, as every word's key is lower case), both practised and counted.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDatabases } from '../src/vocab/db';
import { createVocabulary } from '../src/vocab/vocabulary';
import { levelForms } from '../src/vocab/level-forms';
import { forms } from '../src/phrases/forms';
import { settleFormTable } from '../src/forms/registry';
import { wordJoins } from '../src/vocab/same-word';

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

describe('a German noun', () => {
  it('is saved once, in lower case, whichever casing the dictionary answered with', async () => {
    const vocab = createVocabulary({ forms: levelForms });
    await vocab.load('de');
    // Looked up inside a sentence: the dictionary's page is Büffel.
    forms.learn('de', 'büffel', 'Büffel');
    await vocab.set('de', [{ word: 'büffel', level: 1 }]);
    // Looked up again without its print (Practice, the word list): the lower-case lookup answers büffel itself.
    forms.learn('de', 'büffel', 'büffel');
    await vocab.set('de', [{ word: 'büffel', level: 3 }]);
    expect(vocab.saved('de')).toEqual([{ word: 'büffel', level: 3 }]);
  });

  it('shares its level with its forms, through the dictionary form with its capital', async () => {
    const vocab = createVocabulary({ forms: levelForms });
    await vocab.load('de');
    forms.learn('de', 'löwen', 'Löwe');
    forms.learn('de', 'löwe', 'Löwe');
    settleFormTable('de');
    await vocab.set('de', [{ word: 'löwen', level: 1 }]);
    expect(vocab.saved('de')).toEqual([{ word: 'löwe', level: 1 }]);
    expect(vocab.level('de', 'löwe')).toBe(1);
    expect(levelForms.formsOf('de', 'löwe')).toEqual(['löwen']);
  });

  it('saved twice before is joined into one word, in lower case', () => {
    const joins = wordJoins(
      [
        { word: 'Büffel', level: 1, changed: 2 },
        { word: 'büffel', level: 3, changed: 1 },
      ],
      'de',
      (level) => level,
    );
    expect(joins.map(({ word, from, row }) => [word, from, row.level])).toEqual([['büffel', ['Büffel'], 1]]);
  });
});

describe('a German noun saved in lower case', () => {
  it('is shown with its dictionary form\'s capital once a lookup gave it (daniel-4)', async () => {
    const { shownForm } = await import('../src/vocab/shown-forms');
    expect(shownForm('de', 'hund')).toBe('hund');
    forms.learn('de', 'hund', 'Hund');
    expect(shownForm('de', 'hund')).toBe('Hund');
    forms.learn('de', 'hunde', 'Hund');
    expect(shownForm('de', 'hunde')).toBe('hunde');
    forms.learn('es', 'madrid', 'Madrid');
    expect(shownForm('es', 'madrid')).toBe('madrid');
  });

  it('is shown with the capital a lookup gave, also for a plural\'s dictionary form and a name, and keeps it', async () => {
    const { shownForm, storedShownForm } = await import('../src/vocab/shown-forms');
    const { remember } = await import('../src/dictionary/definition-memory');
    const entry = (word: string, lemma?: string) => ({ word, lemma, definitions: [{ text: 'x', partOfSpeech: 'Noun' }] }) as never;
    remember('wiktionary:11\nde\nantilopen', entry('Antilopen', 'Antilope'));
    remember('wiktionary:11\nde\nanna', entry('Anna'));
    remember('wiktionary:11\nde\nbis', entry('bis'));
    expect(shownForm('de', 'antilope')).toBe('Antilope');
    expect(shownForm('de', 'antilopen')).toBe('Antilopen');
    expect(shownForm('de', 'anna')).toBe('Anna');
    expect(shownForm('de', 'bis')).toBe('bis');
    expect(storedShownForm('de', 'antilope')).toBe('Antilope');
  });
});
