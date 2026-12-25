// @vitest-environment node
// The files in tests/fixtures/anki were made by Anki itself (make.py beside them).
import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ankiPackage } from '../src/anki/package';
import { isAnkiPackage, readAnkiPackage, UnreadableError, type AnkiPackage } from '../src/anki/read-package';

const bytesOf = (name: string): Uint8Array<ArrayBuffer> => new Uint8Array(readFileSync(new URL(`./fixtures/anki/${name}`, import.meta.url)));
const read = (bytes: Uint8Array, mostBytes?: number): Promise<AnkiPackage> => readAnkiPackage(new Blob([bytes as Uint8Array<ArrayBuffer>]), mostBytes);
const why = (bytes: Uint8Array, mostBytes?: number) => read(bytes, mostBytes).then(() => 'read', (error: unknown) => (error instanceof UnreadableError ? error.why : String(error)));
const table = ({ notes, kinds }: AnkiPackage) => notes.map(({ kind, fields, days, studied, deck }) => ({ fields, days, studied, deck, names: kinds.get(kind)!.fields }));

describe('a file from Anki', () => {
  it.each(['today.apkg', 'older.apkg'])('%s: every card, its fields, its deck and how well it is known', async (name) => {
    const names = ['English', 'Spanish'];
    const deck = 'Spanish::Words';
    expect(table(await read(bytesOf(name)))).toEqual([
      { fields: ['the house', 'la <b>casa</b>'], days: 90, studied: true, deck, names },
      { fields: ['to run', 'correr [sound:run.mp3]'], days: 21, studied: true, deck, names },
      { fields: ['the dog', 'el perro'], days: 20, studied: true, deck, names },
      { fields: ['water', 'agua'], days: 1, studied: true, deck, names },
      { fields: ['window', 'ventana'], days: 0, studied: false, deck, names },
      { fields: ['Where is it?', '¿Dónde está?'], days: 30, studied: true, deck, names },
    ]);
  });

  it('without the study history: no card is known', async () => {
    const { notes } = await read(bytesOf('without-history.apkg'));
    expect(notes).toHaveLength(6);
    expect(notes.some(({ studied, days }) => studied || days > 0)).toBe(false);
  });

  it('a whole collection: the cards of every deck', async () => {
    const { notes } = await read(bytesOf('whole.colpkg'));
    expect(notes.map(({ deck }) => deck)).toEqual([...Array(6).fill('Spanish::Words'), ...Array(4).fill('Capitals')]);
  });

  it('HiLight’s own export, with when each card’s text changed', async () => {
    const changed = Date.UTC(2026, 11, 25, 12);
    const long = 'Una frase. '.repeat(200);
    const fields = { word: 'casa', reading: '', definition: 'house', sentence: `<b>casa</b> ${long}`, note: '', book: '' };
    const bytes = await ankiPackage({ language: 'es', name: 'HiLight Spanish', rtl: false, look: { front: 'word', changed: 0 }, cards: [{ guid: 'hilight-es-word-casa', fields, changed, known: true }] }, changed);
    const { notes } = await read(bytes);
    // A text longer than a page of the file is stored apart, over several pages.
    expect(notes).toEqual([{ guid: 'hilight-es-word-casa', kind: expect.any(Number), fields: ['casa', '', 'house', fields.sentence, '', ''], days: 0, studied: false, deck: 'HiLight Spanish', tags: ['HiLight-Known'], changed }]);
  });

  it('keeps only the text of a very long field, without the pictures written into it', async () => {
    const definition = `<img src="data:image/png;base64,${'A'.repeat(300_000)}">house ${'x'.repeat(30_000)}`;
    const fields = { word: 'casa', reading: '', definition, sentence: '', note: '', book: '' };
    const { notes } = await read(await ankiPackage({ language: 'es', name: 'x', rtl: false, look: { front: 'word', changed: 0 }, cards: [{ guid: 'g', fields, changed: 0 }] }, 0));
    expect(notes[0]!.fields[2]).toMatch(/^house x+$/);
    expect(notes[0]!.fields[2]!.length).toBe(4000);
  });
});

describe('a file that gives no cards says why', () => {
  it('is not from Anki', async () => {
    expect(await why(strToU8('%PDF-1.4'))).toBe('not-anki');
    expect(await why(new Uint8Array())).toBe('not-anki');
    expect(await why(zipSync({ 'META-INF/container.xml': strToU8('<x/>') }))).toBe('not-anki');
  });

  it('is damaged', async () => {
    expect(await why(zipSync({ 'collection.anki2': strToU8('no database') }))).toBe('damaged');
    expect(await why(zipSync({ 'collection.anki21b': strToU8('not packed with zstd') }))).toBe('damaged');
    expect(await why(zipSync({ 'collection.anki2': new Uint8Array() }))).toBe('damaged');
  });

  it('stopped in the middle of its download', async () => {
    const whole = bytesOf('today.apkg');
    expect(await why(whole.subarray(0, whole.length / 2))).toBe('damaged');
  });

  it('is larger than a phone can hold, packed either way', async () => {
    expect(await why(bytesOf('today.apkg'), 10_000)).toBe('too-large');
    expect(await why(bytesOf('older.apkg'), 10_000)).toBe('too-large');
  });

  it('never hangs or answers with anything else, wherever one byte is wrong', async () => {
    const whole = await ankiPackage({ language: 'es', name: 'x', rtl: false, look: { front: 'word', changed: 0 }, cards: Array.from({ length: 30 }, (_, i) => ({ guid: `g${i}`, changed: 0, fields: { word: `w${i}`, reading: '', definition: 'd'.repeat(200), sentence: '', note: '', book: '' } })) }, 0);
    for (let at = 0; at < whole.length; at += 97) {
      const damaged = whole.slice();
      damaged[at] = damaged[at]! ^ 0xff;
      expect(['read', 'damaged', 'not-anki', 'too-large']).toContain(await why(damaged));
    }
  });
});

describe('a deck left alone for years', () => {
  afterEach(() => vi.useRealTimers());

  it('says no more that its words are known, only that they were studied', async () => {
    // The cards are due 100,000 days after they were made (make.py), and are overdue long after that.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 101_000 * 24 * 60 * 60 * 1000 });
    const { notes } = await read(bytesOf('today.apkg'));
    expect(notes.map(({ days, studied }) => ({ days, studied }))).toEqual([true, true, true, true, false, true].map((studied) => ({ days: 0, studied })));
  });
});

describe('told from the zip alone', () => {
  it('whether a file is Anki’s', async () => {
    expect(await isAnkiPackage(new Blob([bytesOf('whole.colpkg')]))).toBe(true);
    expect(await isAnkiPackage(new Blob([zipSync({ mimetype: strToU8('application/epub+zip') }) as Uint8Array<ArrayBuffer>]))).toBe(false);
    expect(await isAnkiPackage(new Blob(['plain text']))).toBe(false);
  });
});
