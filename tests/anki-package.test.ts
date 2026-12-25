// @vitest-environment node
// The file's form, as Anki's import reads it. Anki 26.11 itself was tried by hand on 25 Dec 2026: first and second
// imports with progress, edited and moved cards, 50,000 words.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { AnkiLook } from '../src/anki/collection';
import { ankiPackage, type AnkiDeck, type AnkiFields } from '../src/anki/package';

const NOW = Date.UTC(2026, 11, 25, 12);
const card = (word: string, over: Partial<AnkiFields> = {}) => ({ guid: `g-${word}`, changed: NOW - 5000, fields: { word, reading: '', definition: 'd', sentence: `<b>${word}</b>.`, note: '', book: '', ...over } });

async function collectionOf(deck: Partial<AnkiDeck>): Promise<DatabaseSync> {
  const files = unzipSync(await ankiPackage({ language: 'es', name: 'HiLight Spanish', rtl: false, look: { front: 'word', changed: 0 }, cards: [], ...deck }, NOW));
  expect(Object.keys(files)).toEqual(['collection.anki2', 'media']);
  expect(strFromU8(files.media!)).toBe('{}');
  const path = join(mkdtempSync(join(tmpdir(), 'anki-')), 'collection.db');
  writeFileSync(path, files['collection.anki2']!);
  return new DatabaseSync(path);
}

const kindsOf = (db: DatabaseSync) => Object.values(JSON.parse(String(db.prepare('SELECT models FROM col').get()!.models))) as { id: number; did: number; name: string; mod: number; flds: { name: string; rtl: boolean }[]; tmpls: { qfmt: string }[] }[];

describe('an Anki package', () => {
  it('has a note and a new card for every word, in the order given', async () => {
    const db = await collectionOf({ cards: [card('uno'), card('dos')] });
    expect(db.prepare('SELECT guid, mod, sfld FROM notes ORDER BY id').all().map((row) => ({ ...row }))).toEqual([
      { guid: 'g-uno', mod: (NOW - 5000) / 1000, sfld: 'uno' },
      { guid: 'g-dos', mod: (NOW - 5000) / 1000, sfld: 'dos' },
    ]);
    expect(db.prepare('SELECT notes.guid, cards.type, cards.due FROM cards JOIN notes ON notes.id = cards.nid ORDER BY due').all().map((row) => ({ ...row }))).toEqual([
      { guid: 'g-uno', type: 0, due: 1 },
      { guid: 'g-dos', type: 0, due: 2 },
    ]);
  });

  it('gives a language the same deck and kind of card every time, and another language others', async () => {
    const ids = async (language: string) => kindsOf(await collectionOf({ language })).map(({ id, did }) => [id, did]);
    expect(await ids('es')).toEqual(await ids('es'));
    expect(await ids('es')).not.toEqual(await ids('et'));
  });

  it('puts the sentence on the front when asked to, with a newer look and the cards as they were', async () => {
    const of = async (look: AnkiLook) => {
      const db = await collectionOf({ cards: [card('uno')], look });
      return { kind: kindsOf(db)[0]!, notes: db.prepare('SELECT guid, mod, flds FROM notes').all() };
    };
    const [before, after] = [await of({ front: 'word', changed: 0 }), await of({ front: 'sentence', changed: Date.UTC(2027, 1, 1) })];
    // The word stands in for a sentence that is missing.
    expect(after.kind.tmpls[0]!.qfmt).toContain('{{#Sentence}}<div class="sentence">{{Sentence}}</div>{{/Sentence}}{{^Sentence}}<div class="word">{{Word}}</div>{{/Sentence}}');
    expect(after.kind.id).toBe(before.kind.id);
    expect(after.kind.mod).toBeGreaterThan(before.kind.mod);
    expect(after.notes).toEqual(before.notes);
  });

  it('says the language and its direction, and leaves the English definition left to right', async () => {
    const [kind] = kindsOf(await collectionOf({ language: 'ar', name: 'HiLight Arabic', rtl: true }));
    expect(kind!.tmpls[0]!.qfmt).toMatch(/^<div lang="ar" dir="rtl">/);
    expect(kind!.flds.filter(({ rtl }) => rtl).map(({ name }) => name)).toEqual(['Word', 'Reading', 'Sentence', 'Note', 'Book']);
  });
});
