// @vitest-environment node
// Saved phrases when the database refuses to read or write: the session goes on from memory, and the changes are written later.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ stored: new Map<string, unknown>(), failReads: false, failWrites: false }));

vi.mock('../src/phrases/db', () => {
  const key = (language: string, id: string) => `${language}\n${id}`;
  return {
    getPhrases: vi.fn(async (language: string) => {
      if (db.failReads) throw new Error('read refused');
      return [...db.stored].filter(([k]) => k.startsWith(`${language}\n`)).map(([, v]) => v);
    }),
    getAllPhrases: vi.fn(async () => [...db.stored.values()]),
    putPhrases: vi.fn(async (rows: { language: string; id: string }[]) => {
      if (db.failWrites) throw new DOMException('quota', 'QuotaExceededError');
      for (const r of rows) db.stored.set(key(r.language, r.id), r);
    }),
    deletePhrases: vi.fn(async (language: string, ids: string[]) => {
      if (db.failWrites) throw new DOMException('quota', 'QuotaExceededError');
      for (const id of ids) db.stored.delete(key(language, id));
    }),
  };
});

const { createPhraseStore, phraseId } = await import('../src/phrases/store');
const { onStorageProblem } = await import('../src/storage');

const row = (words: string[], level: 1 | 2 = 1) => ({
  language: 'es', id: phraseId(words), text: words.join(' '), words, translation: null, sentence: null, book: null, level, saved: '2026-11-29T10:00:00.000Z',
});

const problems: string[] = [];
onStorageProblem((p) => problems.push(p));

beforeEach(() => {
  db.stored = new Map();
  db.failReads = false;
  db.failWrites = false;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('phrases when the database refuses', () => {
  it('keeps a phrase in memory when the write fails, reports it, and writes it with the next change', async () => {
    const store = createPhraseStore();
    db.failWrites = true;
    await store.put(row(['casa', 'blanca']));
    expect(store.get('es', 'casa blanca')).toBeDefined();
    expect(db.stored.size).toBe(0);
    expect(problems).toContain('phrases-not-saved');

    db.failWrites = false;
    await store.put(row(['no', 'mostraba']));
    expect([...db.stored.keys()].sort()).toEqual(['es\ncasa blanca', 'es\nno mostraba']);
  });

  it('a removal that failed is written later too', async () => {
    const store = createPhraseStore();
    await store.put(row(['casa', 'blanca']));
    db.failWrites = true;
    await store.remove('es', 'casa blanca');
    expect(store.get('es', 'casa blanca')).toBeUndefined();
    db.failWrites = false;
    await store.put(row(['no', 'mostraba']));
    expect([...db.stored.keys()]).toEqual(['es\nno mostraba']);
  });

  it('does not write over stored phrases it could not read, and merges once a read works', async () => {
    db.stored.set('es\ncasa blanca', row(['casa', 'blanca']));
    const store = createPhraseStore();
    db.failReads = true;
    await store.load('es');
    expect(problems).toContain('unavailable');
    await store.put(row(['no', 'mostraba']));
    expect(db.stored.size).toBe(1);

    db.failReads = false;
    await store.load('es');
    expect(store.list('es').map((p) => p.id).sort()).toEqual(['casa blanca', 'no mostraba']);
    expect(db.stored.size).toBe(2);
  });
});
