/**
 * How HiLight keeps the reader's data may change only in ways that every earlier version's data survives
 * (docs/keeping-words-safe.md, rules 1 to 3). This test holds today's format, in tests/fixtures/stored-format.json,
 * against the code:
 *
 * - A stored name that the code no longer uses must be listed as retired, with where its data went: renaming a key
 *   without moving its data would lose it for every reader.
 * - A new stored name is added to the list (one line), so that it is guarded from then on.
 * - A database's version only goes up and its stores are only added; a new version needs a golden copy made after it
 *   (scripts/make-golden-fixture.ts), recorded as `golden`, so that data from before the change is tested to load.
 */
import { describe, expect, it, vi } from 'vitest';
import { BACKED_UP_KEYS } from '../src/app/backup';
import { LEFT_OUT_OF_BACKUP } from '../src/app/left-out-of-backup';
import recorded from './fixtures/stored-format.json';

const { readdirSync } = await vi.importActual<{ readdirSync(path: string): string[] }>('node:fs');
const sources = import.meta.glob<string>('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

type Databases = Record<string, { version: number; stores: string[] }>;

/** Every database the code opens, with the version it asks for and the stores it needs (vocab/db.ts, open). */
function databasesInTheCode(): Databases {
  const found: Databases = {};
  for (const text of Object.values(sources)) {
    for (const match of text.matchAll(/\bopen<\w+>\(\s*'([^']+)',\s*(\d+),[\s\S]*?\[([^\]]*)\],?\s*\)\.catch/g)) {
      const stores = [...match[3]!.matchAll(/'([^']+)'/g)].map((m) => m[1]!).sort();
      found[match[1]!] = { version: Number(match[2]), stores };
    }
  }
  return found;
}

const namesNow = () => [...new Set([...BACKED_UP_KEYS, ...Object.keys(LEFT_OUT_OF_BACKUP)])].sort();

describe('the stored format', () => {
  it('finds the databases in the code (the scan itself works)', () => {
    expect(Object.keys(databasesInTheCode()).sort()).toEqual(['hilight-backup-under-way', 'hilight-changes', 'hilight-copies', 'hilight-diary', 'hilight-library', 'hilight-notes', 'hilight-phrases', 'hilight-practice', 'hilight-vocab']);
  });

  it('drops no stored name without retiring it, with where its data went', () => {
    const now = new Set(namesNow());
    const gone = recorded.names.filter((name) => !now.has(name) && !(name in recorded.retired));
    expect(gone, 'These names are no longer stored. Move their data to their new place in the code, then list each under "retired" in tests/fixtures/stored-format.json with where it went').toEqual([]);
  });

  it('lists every stored name', () => {
    const known = new Set(recorded.names);
    const added = namesNow().filter((name) => !known.has(name));
    expect(added, 'New stored names: add them to "names" in tests/fixtures/stored-format.json').toEqual([]);
  });

  it('only raises database versions and only adds stores, each new version with a golden copy made after it', () => {
    const code = databasesInTheCode();
    const was = recorded.databases as Databases;
    for (const [name, before] of Object.entries(was)) {
      const now = code[name];
      expect(now, `${name} is no longer opened: a database is never dropped while it may hold a reader's data`).toBeDefined();
      expect(now!.version, `${name}: a version only goes up`).toBeGreaterThanOrEqual(before.version);
      expect(before.stores.filter((store) => !now!.stores.includes(store)), `${name}: a store is never dropped`).toEqual([]);
      const changed = now!.version !== before.version || now!.stores.join() !== before.stores.join();
      expect(changed, `${name} changed (version ${before.version} to ${now!.version}). Make a golden copy with scripts/make-golden-fixture.ts, then record the new version, stores and the copy's folder as "golden" in tests/fixtures/stored-format.json`).toBe(false);
    }
    expect(Object.keys(code).filter((name) => !(name in was)), 'New databases: record them in tests/fixtures/stored-format.json, with a golden copy').toEqual([]);
  });

  it('names a golden copy that exists, the newest one', () => {
    const copies = readdirSync('tests/fixtures/golden').filter((name) => /^\d{4}-\d{2}-\d{2}-/.test(name)).sort();
    expect(copies.at(-1)).toBe(recorded.golden);
  });
});
