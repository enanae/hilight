// @vitest-environment node
// The vocabulary when the database fails to read or write for a while and then works again.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  stored: new Map<string, number>(),
  failReads: false,
  failWrites: false,
}));

vi.mock('../src/vocab/db', () => {
  const key = (language: string, word: string) => `${language}\n${word}`;
  return {
    DatabaseBlockedError: class extends Error {},
    getWords: vi.fn(async (language: string) => {
      if (db.failReads) throw new Error('read refused');
      return [...db.stored]
        .filter(([k]) => k.startsWith(`${language}\n`))
        .map(([k, level]) => ({ language, word: k.slice(language.length + 1), level }));
    }),
    putWords: vi.fn(async (rows: { language: string; word: string; level: number }[]) => {
      if (db.failWrites) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      for (const row of rows) db.stored.set(key(row.language, row.word), row.level);
    }),
    deleteWords: vi.fn(async (language: string, words: string[]) => {
      if (db.failWrites) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      for (const word of words) db.stored.delete(key(language, word));
    }),
    getWordRows: vi.fn(async (language: string, words: string[]) =>
      words.flatMap((word) => (db.stored.has(key(language, word)) ? [{ language, word, level: db.stored.get(key(language, word))! }] : [])),
    ),
    writeWords: vi.fn(async (language: string, rows: { language: string; word: string; level: number }[], words: string[]) => {
      if (db.failWrites) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      for (const row of rows) db.stored.set(key(row.language, row.word), row.level);
      for (const word of words) db.stored.delete(key(language, word));
    }),
  };
});

const { createVocabulary } = await import('../src/vocab/vocabulary');
const { putWords } = await import('../src/vocab/db');
import type { VocabChange } from '../src/types';

beforeEach(() => {
  db.stored = new Map([
    ['de\nalt', 2],
    ['de\nhund', 1],
    ['es\ncasa', 1],
  ]);
  db.failReads = false;
  db.failWrites = false;
  vi.mocked(putWords).mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('importing while the database refuses writes', () => {
  it('keeps the language’s stored words beside the imported ones', async () => {
    const vocab = createVocabulary();
    db.failWrites = true;
    expect(await vocab.importRows([{ language: 'de', word: 'neu', level: 1 }])).toBe(1);
    db.failWrites = false;
    await vocab.load('de');
    expect(vocab.level('de', 'neu')).toBe(1);
    expect(vocab.level('de', 'alt')).toBe(2);

    // Marking a stored learning word known changes only that word.
    expect(await vocab.set('de', [{ word: 'hund', level: 2 }])).toEqual([{ word: 'hund', level: 1 }]);
    // The imported word that could not be written goes with the next change.
    expect(db.stored.get('de\nneu')).toBe(1);
    expect(db.stored.get('de\nalt')).toBe(2);
  });
});

describe('writes that fail for a while', () => {
  it('writes the earlier changes again with the next one, so none is lost', async () => {
    const vocab = createVocabulary();
    await vocab.load('es');
    db.failWrites = true;
    await vocab.set('es', [{ word: 'perro', level: 1 }, { word: 'casa', level: 0 }]);
    db.failWrites = false;
    await vocab.set('es', [{ word: 'gato', level: 2 }]);
    expect([...db.stored].filter(([k]) => k.startsWith('es\n'))).toEqual([
      ['es\nperro', 1],
      ['es\ngato', 2],
    ]);
  });

  it('keeps a later level over an earlier one that failed', async () => {
    const vocab = createVocabulary();
    await vocab.load('es');
    db.failWrites = true;
    await vocab.set('es', [{ word: 'perro', level: 1 }]);
    await vocab.set('es', [{ word: 'perro', level: 2 }]);
    db.failWrites = false;
    await vocab.set('es', [{ word: 'gato', level: 1 }]);
    expect(db.stored.get('es\nperro')).toBe(2);
  });
});

describe('a read that fails for a while', () => {
  it('writes nothing for that language until it is read, then merges and catches up', async () => {
    const vocab = createVocabulary();
    db.failReads = true;
    await vocab.load('de');
    await vocab.set('de', [{ word: 'neu', level: 1 }, { word: 'hund', level: 2 }]);
    await vocab.set('de', [{ word: 'hund', level: 0 }]);
    expect(vocab.level('de', 'neu')).toBe(1);
    expect(putWords).not.toHaveBeenCalled();
    expect(db.stored.get('de\nhund')).toBe(1);

    db.failReads = false;
    const heard = vi.fn();
    vocab.subscribe(heard);
    await vocab.load('de');
    // The stored words are back, with the session's changes on top, and the changes are stored.
    expect(vocab.saved('de')).toEqual([
      { word: 'alt', level: 2 },
      { word: 'neu', level: 1 },
    ]);
    expect(heard).toHaveBeenCalledWith({ language: 'de', entries: [{ word: 'alt', level: 2 }] });
    expect([...db.stored].filter(([k]) => k.startsWith('de\n'))).toEqual([
      ['de\nalt', 2],
      ['de\nneu', 1],
    ]);
  });

  it('tries the read again on the next change', async () => {
    const vocab = createVocabulary();
    db.failReads = true;
    await vocab.set('de', [{ word: 'neu', level: 1 }]);
    db.failReads = false;
    await vocab.set('de', [{ word: 'alt', level: 1 }]);
    expect(vocab.level('de', 'hund')).toBe(1);
    expect(db.stored.get('de\nalt')).toBe(1);
    expect(db.stored.get('de\nneu')).toBe(1);
  });

  it('does not stop writes to another language', async () => {
    const vocab = createVocabulary();
    db.failReads = true;
    await vocab.load('de');
    db.failReads = false;
    await vocab.set('es', [{ word: 'perro', level: 2 }]);
    expect(db.stored.get('es\nperro')).toBe(2);
  });
});

describe('two tabs of the app', () => {
  /** Two vocabularies on one channel, as two tabs on one device, each with Spanish loaded. */
  async function twoTabs(name: string) {
    const a = createVocabulary({ tabs: name });
    const b = createVocabulary({ tabs: name });
    await Promise.all([a.load('es'), b.load('es')]);
    return { a, b };
  }
  /** Until the other tab has heard (a BroadcastChannel message arrives as a task). */
  const heard = (vocab: ReturnType<typeof createVocabulary>) => new Promise<VocabChange>((resolve) => {
    const stop = vocab.subscribe((change) => {
      stop();
      resolve(change);
    });
  });

  it('shows a level set in one tab in the other without a reload, told apart from its own changes', async () => {
    const { a, b } = await twoTabs('words-two-tabs-1');
    const told = heard(b);
    await a.set('es', [{ word: 'perro', level: 2 }, { word: 'casa', level: 0 }]);
    const change = await told;
    expect(change).toMatchObject({ language: 'es', elsewhere: true });
    expect(change.before).toBeUndefined();
    expect(b.level('es', 'perro')).toBe(2);
    expect(b.level('es', 'casa')).toBe(0);
  });

  it('keeps a change of its own that is not stored yet', async () => {
    const { a, b } = await twoTabs('words-two-tabs-2');
    db.failWrites = true;
    await b.set('es', [{ word: 'perro', level: 1 }]);
    db.failWrites = false;
    const told = heard(b);
    await a.set('es', [{ word: 'perro', level: 2 }, { word: 'gato', level: 1 }]);
    await told;
    expect(b.level('es', 'perro')).toBe(1);
    expect(b.level('es', 'gato')).toBe(1);
  });

  it('passes over messages that are not about stored words, and words of a language it has not read', async () => {
    const { a, b } = await twoTabs('words-two-tabs-3');
    const heardByB: VocabChange[] = [];
    b.subscribe((change) => heardByB.push(change));
    const channel = new BroadcastChannel('words-two-tabs-3');
    for (const message of ['words', null, { language: 'es' }, { language: 'es', words: [1] }, { language: 'de', words: ['alt'] }]) channel.postMessage(message);
    // The level set last is heard last: by then the others have been passed over.
    const told = heard(b);
    await a.set('es', [{ word: 'perro', level: 2 }]);
    await told;
    channel.close();
    expect(heardByB.map((change) => change.entries)).toEqual([[{ word: 'perro', level: 2 }]]);
    expect(b.level('de', 'alt')).toBe(0);
  });
});
