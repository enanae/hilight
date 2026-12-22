// @vitest-environment node
// The level a reader sees on a word is the level they gave it, in every language (Ane, 22 Dec 2026: "we never want this
// to happen to a reader"). A reader is played with the real table of word forms and the words of the starter book:
// they mark words, forget them, undo, look words up, and close and open HiLight. After every step each word of the
// book is checked:
//   - the word just marked shows the level given;
//   - no word changes its level because of a mark on another word, unless both are forms of one word;
//   - looking a word up changes no level;
//   - the page, repainted from the change alone (reader.ts), shows what the saved words say;
//   - an undo gives back what was shown, and a reload shows the same as before it;
//   - on another phone, with the backup's words and readings alone, every word they marked shows the same.
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8, unzipSync } from 'fflate';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { FormsManifest } from '../src/forms/download';
import { lookUpForms } from '../src/forms/registry';
import { joinTables, parseFormTable, type FormTable } from '../src/forms/table';
import { parseUsualForms, withUsualFirst } from '../src/forms/usual';
import { createFormStore, type FormStore, type FormTables } from '../src/phrases/forms';
import { wordKeyOf } from '../src/text/word-key';
import type { Level } from '../src/types';
import { closeDatabases } from '../src/vocab/db';
import { createLevelForms } from '../src/vocab/level-forms';
import { createVocabulary, undoSet, type Vocabulary } from '../src/vocab/vocabulary';

const ROOT = new URL('../', import.meta.url);
const bytes = (path: string): Uint8Array => new Uint8Array(readFileSync(new URL(path, ROOT)) as ArrayLike<number>);
const MANIFEST = JSON.parse(strFromU8(bytes('public/forms/index.json'))) as FormsManifest;

const WORDS = 1200;
const EARLY_MARKS = 25;
const STEPS = 160;

function usualOf(language: string): ReadonlyMap<string, string> {
  try {
    return parseUsualForms(readFileSync(new URL(`src/forms/usual/${language}.txt`, ROOT), 'utf8') as string);
  } catch {
    return new Map();
  }
}

function realTable(language: string): FormTable {
  const files = MANIFEST.languages[language]!.files.map((file) => parseFormTable(strFromU8(gunzipSync(bytes(`public/forms/${file.path}`)))));
  return withUsualFirst(joinTables(files), usualOf(language));
}

/** Different words of the language's starter book, by their keys. */
function bookWords(language: string): string[] {
  const pages = Object.entries(unzipSync(bytes(`public/starters/${language}.epub`))).filter(([name]) => /x?html?$/u.test(name));
  const text = pages.map(([, page]) => strFromU8(page).replace(/<[^>]+>/gu, ' ')).join(' ');
  return [...new Set((text.match(/[\p{L}\p{M}]+/gu) ?? []).map((word) => wordKeyOf(word, language)))].slice(0, WORDS);
}

/** The same numbers each run, so that a failure can be walked again. */
function random(seed: number): <T>(list: readonly T[]) => T {
  let state = seed;
  return (list) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return list[Math.floor((state / 0x80000000) * list.length)]!;
  };
}

/** A device: what it keeps from one visit to the next, and the visit under way. */
class Device {
  private readonly lemmas = new Map<string, string | null>();
  private readonly readings = new Map<string, string>();
  private settled = false;
  private arrived: (language: string) => void = () => {};
  store!: FormStore;
  vocabulary!: Vocabulary;
  /** The level each word of the page was last painted with. */
  readonly page = new Map<string, Level>();

  constructor(readonly language: string, readonly table: FormTable, readonly words: readonly string[]) {}

  async open(): Promise<void> {
    this.settled = false;
    const tables: FormTables = {
      answer: (language, word) => (this.settled ? lookUpForms(this.table, language, word) : null),
      formsOf: (_language, form) => (this.settled ? this.table.formsOf(form) : []),
      subscribe: (listener) => {
        this.arrived = listener;
        return () => {};
      },
      settled: () => this.settled,
    };
    this.store = createFormStore({
      read: async () => new Map(this.lemmas),
      write: async (_language, lemmas) => lemmas.forEach((lemma, word) => this.lemmas.set(word, lemma)),
      tables,
      readings: {
        read: () => new Map(this.readings),
        add: (_language, readings) => readings.forEach((form, word) => this.readings.set(word, form)),
      },
    });
    this.vocabulary = createVocabulary({ forms: createLevelForms(this.store) });
    this.vocabulary.subscribe((change) => {
      const changed = change.all ? this.words : [...change.entries.map(({ word }) => word), ...(change.forms ?? [])];
      for (const word of changed) if (this.page.has(word)) this.page.set(word, this.level(word));
    });
    await this.vocabulary.load(this.language);
    for (const word of this.words) this.page.set(word, this.level(word));
  }

  /** The reader's next phone: it has their saved words and readings from a backup, and none of the lookups made on this one. */
  async moveToAnotherPhone(): Promise<void> {
    this.lemmas.clear();
    await this.open();
  }

  /** The table of word forms is read. */
  async tableArrives(): Promise<void> {
    this.settled = true;
    this.arrived(this.language);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }

  guess(word: string, form: string): void {
    this.lemmas.set(word, form);
  }

  level(word: string): Level {
    return this.vocabulary.level(this.language, word);
  }

  savedUnder(word: string): string {
    return this.vocabulary.levelWord(this.language, word);
  }

  shown(): Map<string, Level> {
    return new Map(this.words.map((word) => [word, this.level(word)]));
  }

  mark(word: string, level: Level) {
    return this.vocabulary.set(this.language, [{ word, level }]);
  }
}

function differences(before: ReadonlyMap<string, Level>, now: ReadonlyMap<string, Level>, what: string): string[] {
  return [...before].filter(([word, level]) => now.get(word) !== level).map(([word, level]) => `${what}: ${word} showed ${level}, shows ${now.get(word)}`);
}

/** Play one reader; what went wrong, in words. */
async function wrongLevels(language: string, seed: number): Promise<string[]> {
  await closeDatabases();
  indexedDB = new IDBFactory();
  const pick = random(seed);
  const table = realTable(language);
  const words = bookWords(language);
  const candidatesOf = (word: string) => lookUpForms(table, language, word)?.candidates ?? [];
  const severalForms = words.filter((word) => candidatesOf(word).length > 1);
  const anyWord = () => (pick([true, true, false]) && severalForms.length > 0 ? pick(severalForms) : pick(words));
  const wrong: string[] = [];
  const device = new Device(language, table, words);

  // Earlier lookups left guesses, some of them wrong; words are marked before the table is read.
  for (const word of severalForms.slice(0, 300)) device.guess(word, pick(candidatesOf(word)));
  await device.open();
  const early = new Map<string, Level>();
  for (let i = 0; i < EARLY_MARKS; i++) {
    const word = anyWord();
    const level = pick<Level>([1, 2]);
    await device.mark(word, level);
    if (device.level(word) !== level) wrong.push(`marked early: ${word} was given ${level}, shows ${device.level(word)}`);
    early.set(word, level);
  }
  await device.tableArrives();
  const lastEarly = new Map([...early].map(([word, level]) => [device.savedUnder(word), level]));
  for (const word of early.keys()) {
    if (device.level(word) !== lastEarly.get(device.savedUnder(word))) wrong.push(`the table came: ${word} was given ${early.get(word)}, shows ${device.level(word)}`);
  }

  const marked = new Set(early.keys());
  for (let step = 0; step < STEPS; step++) {
    const word = anyWord();
    const before = device.shown();
    const action = pick(['mark', 'mark', 'mark', 'forget', 'undo', 'look up', ...(step % 40 === 39 ? ['reopen', 'reopen', 'reopen', 'reopen', 'reopen', 'reopen'] : [])]);
    if (action === 'look up') {
      const found = pick([...candidatesOf(word), word]);
      device.store.learn(language, word, found, true);
      // A word marked before its dictionary form was known joins it, and its other forms take its level then.
      const lost = differences(before, device.shown(), `${word} looked up, found as ${found}`).filter((line) => !line.includes(' showed 0,'));
      wrong.push(...lost);
    } else if (action === 'reopen') {
      await device.open();
      await device.tableArrives();
      wrong.push(...differences(before, device.shown(), 'reopened'));
    } else {
      const level = action === 'forget' ? 0 : pick<Level>([1, 2]);
      const savedUnder = new Map(words.map((other) => [other, device.savedUnder(other)]));
      const previous = await device.mark(word, level);
      marked.add(word);
      if (device.level(word) !== level) wrong.push(`${word} was given ${level}, shows ${device.level(word)}`);
      const now = device.savedUnder(word);
      for (const [other, was] of before) {
        if (device.level(other) === was || device.savedUnder(other) === now || savedUnder.get(other) === savedUnder.get(word)) continue;
        wrong.push(`${word} was given ${level}: ${other} showed ${was}, shows ${device.level(other)}`);
      }
      if (action === 'undo') {
        await undoSet(device.vocabulary, language, previous)();
        wrong.push(...differences(before, device.shown(), `${word} undone`));
      }
    }
    wrong.push(...differences(device.page, device.shown(), `page not repainted after ${action} ${word}`));
    for (const other of words) device.page.set(other, device.level(other));
  }
  const before = device.shown();
  await device.moveToAnotherPhone();
  await device.tableArrives();
  wrong.push(...differences(new Map([...before].filter(([word]) => marked.has(word))), device.shown(), 'on another phone'));
  return wrong;
}

describe('the level shown is the level given', { timeout: 60_000 }, () => {
  it.each(Object.keys(MANIFEST.languages))('in %s, whatever the reader does', async (language) => {
    expect(await wrongLevels(language, 7)).toEqual([]);
  });
});
