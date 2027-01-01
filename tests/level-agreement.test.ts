// @vitest-environment node
// The level a reader sees on a word is the level they gave it, in every language (Ane, 22 Dec 2026: "we never want this
// to happen to a reader"). A reader is played with the real table of word forms and the words of the starter book:
// they mark words, forget them, undo, look words up, and close and open HiLight. After every step each word of the
// book is checked:
//   - the word just marked shows the level given;
//   - no word changes its level because of a mark on another word, unless both are forms of one word;
//   - looking a word up changes no level;
//   - the page, repainted from the change alone (reader.ts), shows what the saved words say;
//   - Vocabulary and Practice, which go through the saved words, have each at the level it shows in the book;
//   - a level given by Practice, or to several words at once by Sort, shows, and Sort's Undo gives back what was shown;
//   - a word shows the same level whether it is selected or not (Ane, 30 Dec 2026), and a level pressed on it while the
//     word panel defines it as another of its dictionary words is the one it shows from then on;
//   - an undo gives back what was shown, and a reload shows the same as before it;
//   - on another phone, with the backup's words, readings and lookups, every word shows the same.
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8, unzipSync } from 'fflate';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import type { FormsManifest } from '../src/forms/download';
import { lookUpForms } from '../src/forms/registry';
import { followedByLevels, joinTables, parseFormTable, type FormTable } from '../src/forms/table';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { createFormStore, type FormStore, type FormTables } from '../src/phrases/forms';
import { lookupsForSavedWords, lookupsToTake } from '../src/phrases/looked-up';
import { wordKeyOf } from '../src/text/word-key';
import { NO_PAIRS, parseWordPairs, type WordPairs } from '../src/forms/word-pairs';
import type { Level } from '../src/types';
import { saveLevelOf } from '../src/reader/save-level';
import { closeDatabases } from '../src/vocab/db';
import { createLevelForms } from '../src/vocab/level-forms';
import { createVocabulary, putBack, undoSet, type Vocabulary } from '../src/vocab/vocabulary';

/** The device under test, which the word in focus (context-word.ts) asks in place of the app's own vocabulary and forms. */
const open = vi.hoisted(() => ({ device: null as unknown as { vocabulary: Vocabulary; store: FormStore } }));
vi.mock('../src/vocab/vocabulary', async (original) => ({
  ...(await original<typeof import('../src/vocab/vocabulary')>()),
  vocabulary: { level: (...of: [string, string]) => open.device.vocabulary.level(...of), levelWord: (...of: [string, string]) => open.device.vocabulary.levelWord(...of) },
}));
vi.mock('../src/phrases/forms', async (original) => {
  const real = await original<typeof import('../src/phrases/forms')>();
  return {
    ...real,
    forms: {
      ...real.forms,
      candidates: (...of: [string, string]) => open.device.store.candidates(...of),
      readingOf: (...of: [string, string]) => open.device.store.readingOf(...of),
      readAs: (...of: [string, string, string]) => open.device.store.readAs(...of),
    },
  };
});
const { followHere, keepReadingOf } = await import('../src/app/context-word');

const ROOT = new URL('../', import.meta.url);
const bytes = (path: string): Uint8Array => new Uint8Array(readFileSync(new URL(path, ROOT)) as ArrayLike<number>);
const MANIFEST = JSON.parse(strFromU8(bytes('public/forms/tables.json'))) as FormsManifest;

const WORDS = 1200;
const EARLY_MARKS = 25;
const STEPS = 160;
const PRACTISED = 40;
const SORTS = 10;
const SELECTED = 30;

function usualOf(language: string): ReadonlyMap<string, string> {
  try {
    return parseUsualForms(readFileSync(new URL(`src/forms/usual/${language}.txt`, ROOT), 'utf8') as string);
  } catch {
    return new Map();
  }
}

function pairsOf(language: string): WordPairs {
  try {
    return parseWordPairs(readFileSync(new URL(`src/forms/pairs/${language}.txt`, ROOT), 'utf8') as string);
  } catch {
    return NO_PAIRS;
  }
}

function realTable(language: string): FormTable {
  const files = MANIFEST.languages[language]!.files.map((file) => parseFormTable(strFromU8(gunzipSync(bytes(`public/forms/${file.path}`)))));
  return followedByLevels(tableInUse(joinTables(files), language, usualOf(language), pairsOf(language)));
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

  /** The reader's next phone: it has their saved words and readings from a backup, and of the lookups made on this one those the backup takes. */
  async moveToAnotherPhone(): Promise<void> {
    const saved = new Set(this.vocabulary.saved(this.language).map(({ word }) => word));
    const lookups = lookupsForSavedWords({ formWithoutLookups: this.store.formWithoutLookups, levelWord: this.vocabulary.levelWord }, this.language, this.lemmas, saved);
    this.lemmas.clear();
    for (const [word, form] of lookupsToTake(lookups, this.lemmas, () => false)) this.lemmas.set(word, form);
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

  /** The saved words whose own level is not the one they show in the book: Vocabulary lists the first, Practice asks by it. */
  rowsApart(): string[] {
    return this.vocabulary
      .saved(this.language)
      .filter(({ word, level }) => this.level(word) !== level)
      .map(({ word, level }) => `${word} is saved at ${level}, shows ${this.level(word)}`);
  }

  shown(): Map<string, Level> {
    return new Map(this.words.map((word) => [word, this.level(word)]));
  }

  mark(word: string, level: Level) {
    return this.vocabulary.set(this.language, [{ word, level }]);
  }
}

/**
 * Select words that the word panel can define as more than one dictionary word, Unknown ones and ones with a level, as
 * each of those, and press a level. Selecting is only the panel's note on the span (followHere): the level shown is
 * vocabulary.level, on the page and in the panel.
 */
async function pressOnSelected(device: Device, words: readonly string[]): Promise<string[]> {
  const { language, vocabulary, store } = device;
  open.device = device;
  const wrong: string[] = [];
  // Each press changes the level: Unknown words are given one, and the others lose or change theirs.
  const pressed = (level: Level | undefined): Level => (level === 0 ? 1 : level === 1 ? 2 : 0);
  for (const word of words) {
    for (const defined of [word, ...store.candidates(language, word)]) {
      const before = device.shown();
      const span = { dataset: { word, level: String(before.get(word)) } } as unknown as HTMLElement;
      followHere(language, span, defined);
      wrong.push(...differences(before, device.shown(), `${word} selected and defined as ${defined}`));
      if (Number(span.dataset.level) !== before.get(word)) wrong.push(`${word} showed ${before.get(word)}, painted ${span.dataset.level} once selected`);
      const level = pressed(before.get(word));
      keepReadingOf(language, span);
      await saveLevelOf(span, level, language, vocabulary);
      followHere(language, null, null);
      if (device.level(word) !== level) wrong.push(`${word} defined as ${defined} was given ${level}, shows ${device.level(word)}`);
      if (device.page.get(word) !== level) wrong.push(`${word} defined as ${defined} was given ${level}, the page has ${device.page.get(word)}`);
    }
  }
  return wrong;
}

/** Practice moves one saved word to another level, and back with ‹ Previous (PracticeView.tsx, storeLevel). */
async function practise(device: Device, item: string): Promise<string[]> {
  const before = device.shown();
  const was = device.level(item);
  const level: Level = was === 1 ? 2 : 1;
  await device.mark(device.savedUnder(item), level);
  const wrong = device.level(item) === level ? [] : [`practised: ${item} was given ${level}, shows ${device.level(item)}`];
  await device.mark(device.savedUnder(item), was);
  return [...wrong, ...differences(before, device.shown(), `${item} practised and taken back`)];
}

/** Sort gives levels to several words at once, and takes them back with its Undo (sort.ts, saveOutcomes and restoreWords). */
async function sort(device: Device, words: readonly string[], levelOf: () => Level): Promise<string[]> {
  const { language, vocabulary } = device;
  const before = device.shown();
  const outcomes = [...new Map(words.map((word) => [device.savedUnder(word), word])).values()].map((word) => ({ word, level: levelOf() }));
  const was = outcomes.map(({ word }) => ({ word, level: device.level(word) }));
  await vocabulary.set(language, outcomes);
  // Two words of one round can be forms of one word, as marking shows (घोड़ों and घोड़े): the level given last is theirs.
  const last = new Map(outcomes.map(({ word, level }) => [device.savedUnder(word), level]));
  const wrong = outcomes.filter(({ word }) => device.level(word) !== last.get(device.savedUnder(word))).map(({ word, level }) => `sorted: ${word} was given ${level}, shows ${device.level(word)}`);
  await putBack(vocabulary, language, was, { byWord: true });
  return [...wrong, ...differences(before, device.shown(), `sort of ${outcomes.map(({ word }) => word).join(', ')} undone`)];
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
    early.delete(word);
    early.set(word, level);
  }
  await device.tableArrives();
  const lastEarly = new Map([...early].map(([word, level]) => [device.savedUnder(word), level]));
  for (const word of early.keys()) {
    if (device.level(word) !== lastEarly.get(device.savedUnder(word))) wrong.push(`the table came: ${word} was given ${early.get(word)}, shows ${device.level(word)}`);
  }

  let marked = new Set(early.keys());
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
      const given = new Set(marked);
      const previous = await device.mark(word, level);
      marked.add(word);
      if (device.level(word) !== level) wrong.push(`${word} was given ${level}, shows ${device.level(word)}`);
      const now = device.savedUnder(word);
      for (const [other, was] of before) {
        if (device.level(other) === was || device.savedUnder(other) === now || savedUnder.get(other) === savedUnder.get(word)) continue;
        wrong.push(`${word} was given ${level}: ${other} showed ${was}, shows ${device.level(other)}`);
      }
      // A word that took its level from this one, through a lookup made on this phone, was not given it itself.
      for (const [other, was] of before) if (other !== word && device.level(other) !== was) marked.delete(other);
      if (action === 'undo') {
        await undoSet(device.vocabulary, language, previous)();
        marked = given;
        wrong.push(...differences(before, device.shown(), `${word} undone`));
      }
    }
    wrong.push(...device.rowsApart().map((row) => `after ${action} ${word}: ${row}`));
    wrong.push(...differences(device.page, device.shown(), `page not repainted after ${action} ${word}`));
    for (const other of words) device.page.set(other, device.level(other));
  }
  const inSeveral = severalForms.filter((word) => device.level(word) === 0).slice(0, SELECTED);
  wrong.push(...(await pressOnSelected(device, [...inSeveral, ...severalForms.filter((word) => device.level(word) !== 0).slice(0, SELECTED)])));
  for (const { word } of device.vocabulary.saved(language).slice(0, PRACTISED)) wrong.push(...(await practise(device, word)));
  for (let round = 0; round < SORTS; round++) {
    const waiting = Array.from({ length: 12 }, anyWord).filter((word) => device.level(word) === 0);
    wrong.push(...(await sort(device, waiting, () => pick<Level>([1, 2]))));
  }
  const before = device.shown();
  await device.moveToAnotherPhone();
  await device.tableArrives();
  wrong.push(...differences(before, device.shown(), 'on another phone'));
  return wrong;
}

describe('the level shown is the level given', { timeout: 60_000 }, () => {
  it.each(Object.keys(MANIFEST.languages))('in %s, whatever the reader does', async (language) => {
    expect(await wrongLevels(language, 7)).toEqual([]);
  });

  // Found by 36 more readers in each language (22 Dec 2026): each of these saw a wrong level.
  it.each<[string, number, string]>([
    ['fi', 9, 'Undo after a sort left a level on a word saved as itself'],
    ['pl', 19, 'a word changed with another that only its dictionary form is spelled like'],
    ['de', 24, 'the page kept the old mark after a lookup'],
    ['nl', 27, 'a sort gave levels to a word and to a form of it at once'],
    ['it', 29, 'a level moved when HiLight was opened again'],
    ['de', 30, 'a word showed no level on another phone'],
    ['fi', 102, 'a level given before the table was read took a word from another, which kept its level'],
  ])('in %s, reader %i: %s', async (language, seed) => {
    expect(await wrongLevels(language, seed)).toEqual([]);
  });
});
