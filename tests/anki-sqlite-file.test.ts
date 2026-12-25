// @vitest-environment node
// The database file written by hand is read back by SQLite itself, which also checks every page of it.
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sqliteFile, type SqliteValue } from '../src/anki/sqlite-file';

const SQL = 'CREATE TABLE words (id integer primary key, word text, count integer)';

function opened(rows: { rowid: number; values: SqliteValue[] }[]): DatabaseSync {
  const path = join(mkdtempSync(join(tmpdir(), 'sqlite-file-')), 'words.db');
  writeFileSync(path, sqliteFile([{ name: 'words', sql: SQL, rows }, { name: 'empty', sql: 'CREATE TABLE empty (id integer primary key)', rows: [] }]));
  return new DatabaseSync(path);
}

const row = (rowid: number, word: SqliteValue, count: SqliteValue = 0) => ({ rowid, values: [null, word, count] });
const soundness = (db: DatabaseSync) => db.prepare('PRAGMA integrity_check').all().map((line) => Object.values(line)[0]);

describe('a database file', () => {
  it('holds every kind of value: text in any script, whole numbers of any size, and nothing', () => {
    const db = opened([row(1, 'niño 🐘 مرحبا', 0), row(2, '', 1), row(3, null, -5), row(4, 'x', 1_798_212_665_000), row(1_798_212_665_123, 'late', -1_798_212_665_000)]);
    expect(soundness(db)).toEqual(['ok']);
    expect(db.prepare('SELECT * FROM words').all().map((r) => Object.values(r))).toEqual([
      [1, 'niño 🐘 مرحبا', 0],
      [2, '', 1],
      [3, null, -5],
      [4, 'x', 1_798_212_665_000],
      [1_798_212_665_123, 'late', -1_798_212_665_000],
    ]);
    expect(db.prepare('SELECT * FROM empty').all()).toEqual([]);
  });

  it.each([1, 200, 5_000, 120_000])('holds %i rows, each found by its number', (count) => {
    const db = opened(Array.from({ length: count }, (_, i) => row(1_798_212_665_000 + i, `word ${i} ${'é'.repeat(i % 90)}`, i)));
    expect(soundness(db)).toEqual(['ok']);
    expect(db.prepare('SELECT count(*) AS n, sum(count) AS sum FROM words').get()).toEqual({ n: count, sum: (count * (count - 1)) / 2 });
    expect(db.prepare('SELECT count FROM words WHERE id = ?').get(1_798_212_665_000 + count - 1)).toEqual({ count: count - 1 });
  });

  it('holds rows of every length around the most a page takes, and far longer ones', () => {
    const lengths = [...Array.from({ length: 60 }, (_, i) => 4_030 + i), 489, 490, 8_150, 8_190, 60_000];
    const db = opened(lengths.map((length, i) => row(i + 1, 'a'.repeat(length - 1) + 'z', length)));
    expect(soundness(db)).toEqual(['ok']);
    expect(db.prepare("SELECT count(*) AS wrong FROM words WHERE length(word) != count OR substr(word, -1) != 'z'").get()).toEqual({ wrong: 0 });
  });

  it('is sound at every number of pages where the tree grows a level', () => {
    // A row of 2,000 letters fills half a page: 2 rows a leaf, and about 400 leaves under one page.
    for (const count of [2, 3, 700, 750, 800, 820, 900]) {
      const db = opened(Array.from({ length: count }, (_, i) => row(1_798_212_665_000 + i, 'b'.repeat(2_000))));
      expect(soundness(db)).toEqual(['ok']);
    }
  });
});
