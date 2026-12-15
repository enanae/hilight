// @vitest-environment node
// Notes when the database refuses to read or write: the session goes on from memory, the problem is said once, and the changes are written later.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ stored: new Map<string, unknown>(), failReads: false, failWrites: false }));

vi.mock('../src/notes/db', () => {
  const key = (language: string, word: string) => `${language}\n${word}`;
  return {
    getNotes: vi.fn(async (language: string) => {
      if (db.failReads) throw new Error('read refused');
      return [...db.stored].filter(([k]) => k.startsWith(`${language}\n`)).map(([, v]) => v);
    }),
    getAllNotes: vi.fn(async () => [...db.stored.values()]),
    putNotes: vi.fn(async (rows: { language: string; word: string }[]) => {
      if (db.failWrites) throw new DOMException('quota', 'QuotaExceededError');
      for (const r of rows) db.stored.set(key(r.language, r.word), r);
    }),
    deleteNotes: vi.fn(async (language: string, words: string[]) => {
      if (db.failWrites) throw new DOMException('quota', 'QuotaExceededError');
      for (const w of words) db.stored.delete(key(language, w));
    }),
  };
});

const { createNoteStore } = await import('../src/notes/store');
const { onStorageProblem } = await import('../src/storage');

const problems: string[] = [];
onStorageProblem((p) => problems.push(p));

beforeEach(() => {
  db.stored = new Map();
  db.failReads = false;
  db.failWrites = false;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('notes when the database refuses', () => {
  it('keeps a note in memory when the write fails, says so once, and writes it with the next change', async () => {
    const store = createNoteStore();
    db.failWrites = true;
    await store.set('es', 'casa', 'house');
    await store.set('es', 'perro', 'dog');
    expect(store.get('es', 'casa')).toBe('house');
    expect(db.stored.size).toBe(0);
    expect(problems.filter((p) => p === 'notes-not-saved')).toHaveLength(1);

    db.failWrites = false;
    await store.set('es', 'gato', 'cat');
    expect([...db.stored.keys()].sort()).toEqual(['es\ncasa', 'es\ngato', 'es\nperro']);
  });

  it('a language that could not be read keeps the session\'s notes and merges them once a read works', async () => {
    db.stored.set('es\nmesa', { language: 'es', word: 'mesa', text: 'table', updated: '2026-11-30T00:00:00.000Z' });
    db.failReads = true;
    const store = createNoteStore();
    await store.set('es', 'casa', 'house');
    expect(store.get('es', 'casa')).toBe('house');
    expect(db.stored.has('es\ncasa')).toBe(false);
    expect(problems).toContain('unavailable');

    db.failReads = false;
    await store.load('es');
    expect(store.get('es', 'mesa')).toBe('table');
    expect(store.get('es', 'casa')).toBe('house');
    expect(db.stored.has('es\ncasa')).toBe(true);
  });
});
