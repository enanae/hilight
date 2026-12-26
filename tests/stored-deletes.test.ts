/**
 * Stored data only gains (docs/keeping-words-safe.md, rule 1): only the places listed here may delete a stored value,
 * a database or a cache, each for its reason, and each as many times as counted. A change of format writes the new
 * form and leaves the old one; a new delete is added here only once a reviewer agrees that it can never take a
 * reader's words, places, books or settings.
 */
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(['../src/**/*.{ts,tsx,js}', '!../src/**/*.test.*'], { query: '?raw', import: 'default', eager: true });

const DELETES = /removeStored\(|\.removeItem\(|deleteDatabase\(|deleteObjectStore\(|caches\.delete\(/g;

/** File: how many deletes it holds, and why each may delete. */
const ALLOWED: Record<string, { count: number; why: string }> = {
  'src/storage.ts': { count: 2, why: 'removeStored itself, which the places below call' },
  'src/service-worker.js': { count: 1, why: "the app's own files of earlier versions, never the reader's data; the last version that started well stays" },
  'src/delete-everything.ts': { count: 7, why: "the reader's own Delete everything, after they confirm it" },
  'src/app/opening.ts': { count: 1, why: "the last book's title shown while the app loads, a hint that is written again" },
  'src/app/space.ts': {
    count: 2,
    why: 'copies of words kept before levels followed dictionary forms: after 30 to 90 days; and, at each start, file caches of HiLight’s that this version does not use (never a database or a stored value)',
  },
  'src/downloads/file-store.ts': { count: 3, why: 'downloaded language packs, translation models and voices, which download again when needed (the store, its type and its cache)' },
  'src/app/backup-under-way.ts': { count: 1, why: 'the note that a backup is being added, only once all of it is in or the reader is told that it is not' },
  'src/voice/built-in-voice.ts': { count: 1, why: "downloaded voices for reading aloud, on the reader's Remove in Settings, Data; they download again when needed" },
  'src/translate/translator.ts': { count: 1, why: 'downloaded translation models, which download again when needed' },
  'src/translate/bergamot.ts': { count: 1, why: 'downloaded translation models, which download again when needed' },
  'src/dictionary/word-history.ts': { count: 1, why: 'old caches of word histories from Wiktionary, fetched again when needed' },
  'src/diary/sittings.ts': { count: 1, why: "the reading log's old copy in localStorage, only after it is written to its database" },
};

function deletesInTheCode(): Record<string, number> {
  const found: Record<string, number> = {};
  for (const [path, text] of Object.entries(sources)) {
    const file = path.replace(/^\.\.\//, '');
    const count = [...text.replace(/^\s*(\/\/|\*).*$/gm, '').matchAll(DELETES)].length;
    if (count > 0) found[file] = count;
  }
  return found;
}

describe('deleting stored data', () => {
  it('happens only in the listed places, as often as counted', () => {
    const found = deletesInTheCode();
    const unexpected = Object.entries(found).filter(([file, count]) => ALLOWED[file]?.count !== count).map(([file, count]) => `${file}: ${count} (allowed ${ALLOWED[file]?.count ?? 0})`);
    expect(unexpected, 'A new delete of stored data: see the header of tests/stored-deletes.test.ts').toEqual([]);
  });

  it('lists no place that deletes nothing any more', () => {
    const found = deletesInTheCode();
    expect(Object.keys(ALLOWED).filter((file) => !(file in found))).toEqual([]);
  });
});
