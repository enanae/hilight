// @vitest-environment node
/**
 * A kept read of a book is used again only while its text is split into words the same way (22 Dec 2026). The key says
 * so, and must change with everything that changes a split.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { setFormTable } from '../src/forms/registry';
import type { FormTable } from '../src/forms/table';
import { setChineseScript } from '../src/text/chinese-script';
import { readBesideOtherPack, readByMarkedWords } from '../src/text/analysers/japanese-marked-words';
import { setCorrections } from '../src/text/corrections';
import { useGrammarLists } from '../src/text/grammar-lists';
import { setHyphenatedWords } from '../src/text/hyphenated-words';
import { setParticleVerbs } from '../src/text/particle-verbs';
import { splittingKey } from '../src/text/splitting-key';
import { setThaiWords } from '../src/text/thai-words';
import { setAnalyser, setSkippedWords, type Analyser } from '../src/text/tokenizer';
import { setVietnameseWords } from '../src/text/vietnamese-words';

const NO_CORRECTIONS = { joins: [], splits: [], forms: [], names: [] };
const table = (pairs: number) => ({ size: { pairs, lemmas: 1 } }) as unknown as FormTable;
const pack = (key?: string): Analyser => ({ tokenize: () => [], ...(key && { key: () => key }) });

afterEach(() => setAnalyser('ko', null));

describe('the key of a word splitting', () => {
  const changes: [what: string, language: string, change: () => void][] = [
    ['a correction', 'es', () => setCorrections('es', { ...NO_CORRECTIONS, joins: ['a través'] })],
    ['another correction', 'es', () => setCorrections('es', { ...NO_CORRECTIONS, forms: [{ printed: 'fue', form: 'ser' }] })],
    ['a word set aside with Not for me', 'es', () => setSkippedWords('es', new Set(['casa']))],
    ['a joined verb learnt', 'de', () => setParticleVerbs('de', new Map([['fängt\nan\n', 'anfangen']]))],
    ['a table of word forms', 'de', () => setFormTable('de', table(1))],
    ['a rebuilt table of word forms', 'de', () => setFormTable('de', table(2))],
    // The test setup loads those of the languages that have them.
    ['the grammar lists', 'ca', () => useGrammarLists('ca', '')],
    ['the list of words with a hyphen', 'fr', () => setHyphenatedWords('fr', ['arc-en-ciel'])],
    ['the Vietnamese words', 'vi', () => setVietnameseWords({ counts: new Map(), total: 1 })],
    ['the Thai words', 'th', () => setThaiWords(['ผู้หญิง'])],
    ['the Chinese script', 'zh', () => setChineseScript('simplified')],
    ['a word marked with the other Japanese pack', 'ja', () => readByMarkedWords([{ pack: 'ipadic', words: new Set(['神様']) }], 'sudachi')],
    ["the other Japanese pack's splits of the book", 'ja', () => readBesideOtherPack(() => undefined, 'ipadic-1')],
    ['a language pack', 'ko', () => setAnalyser('ko', pack('kiwi-1'))],
  ];
  it.each(changes)('changes with %s', (_, language, change) => {
    const before = splittingKey(language);
    expect(splittingKey(language)).toBe(before);
    change();
    expect(splittingKey(language)).not.toBe(before);
  });

  it("changes with a new version of the language's pack", () => {
    setAnalyser('ko', pack('kiwi-1'));
    const before = splittingKey('ko');
    setAnalyser('ko', pack('kiwi-2'));
    expect(splittingKey('ko')).not.toBe(before);
  });

  it('is none for an analyser that does not say which it is, so that nothing is kept', () => {
    setAnalyser('ko', pack());
    expect(splittingKey('ko')).toBeNull();
  });

  it('stays the same for what changes in another language', () => {
    const before = splittingKey('it');
    setCorrections('es', { ...NO_CORRECTIONS, joins: ['sin embargo'] });
    setSkippedWords('es', new Set(['perro']));
    expect(splittingKey('it')).toBe(before);
  });
});

// ─── Nothing changeable is left out ──────────────────────────────────

const sources = import.meta.glob<string>('../src/**/*.ts', { query: '?raw', import: 'default', eager: true });

/** What a module of the word splitting may hold that is not in the key, and why it changes no split. */
const CHANGES_NO_SPLIT: Record<string, string> = {
  'src/forms/tables-in-use.ts settled': 'whether the table is still awaited; the table itself is in the key',
  'src/forms/tables-in-use.ts kept': 'what a table said last time, for the levels alone, until the table is in use',
  'src/forms/tables-in-use.ts listeners': 'who hears of a table',
  'src/forms/registry.ts olderBooks': "read by dictionaryForms, not by the word splitting, which asks the table's own forms",
  'src/downloads/no-room.ts notKept': 'whether the reader is told that a download could not be kept',
  'src/text/book-names.ts kept': 'the names of the book, worked out from its read',
  'src/text/chinese-script.ts reading': 'how readings are written',
};

/** What holds the things the key describes, by its describing function. */
const IN_THE_KEY = /^(?:src\/text\/(?:corrections\.ts registry|skipped-words\.ts skippedWords|particle-verbs\.ts learnedVerbs|grammar-lists\.ts files|hyphenated-words\.ts files|vietnamese-words\.ts (?:words|describing)|thai-words\.ts (?:thaiWords|grammarWords|thaiListHash)|chinese-script\.ts current|tokenizer\.ts analysers|analysers\/japanese-marked-words\.ts (?:packInUse|markedWith|marked|otherReading|otherPack|markedKey))|src\/forms\/tables-in-use\.ts tables)$/;

/** Worked out from the text or the code alone, or a load under way. */
const WORKED_OUT = /^(?:src\/\S+ (?:made|loading|segmenters|elisions|proclitics|normalised|primaryLanguages|indexes|letterPatterns))$/;

function resolve(from: string, path: string): string | null {
  const base = new URL(path, `file:///${from}`).pathname.slice(1);
  return [`${base}.ts`, base, `${base}/index.ts`].find((file) => `../${file}` in sources) ?? null;
}

/** Every module the word splitting is made of: what book-text.ts imports, and what that imports. */
function modulesOfTheSplitting(): string[] {
  const found = new Set<string>();
  const left = ['src/text/book-text.ts', 'src/text/sentence-stops.ts', 'src/dictionary/casing.ts', 'src/text/chinese-script.ts'];
  while (left.length > 0) {
    const file = left.pop()!;
    if (found.has(file)) continue;
    found.add(file);
    for (const [, path] of sources[`../${file}`]!.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from '(\.[^']+)'/gm)) {
      const next = resolve(file, path!);
      if (next) left.push(next);
    }
  }
  return [...found];
}

/** What a module can change while the page is open: its variables, and its maps, sets and signals that start empty, and its word lists. */
function changeableIn(file: string): string[] {
  const changeable = /^(?:export )?(?:let (\w+)|const (\w+)(?::[^=]*)? = (?:new (?:Map|Set|WeakMap)(?:<.*>)?\(\)|signal\b|wordLists\())/gm;
  return [...sources[`../${file}`]!.matchAll(changeable)].map((match) => `${file} ${match[1] ?? match[2]}`);
}

describe('everything the word splitting can change', () => {
  it('is in the key, or listed with why it changes no split', () => {
    const all = modulesOfTheSplitting().flatMap(changeableIn);
    expect(all).toContain('src/text/corrections.ts registry');
    const unknown = all.filter((name) => !IN_THE_KEY.test(name) && !WORKED_OUT.test(name) && !(name in CHANGES_NO_SPLIT));
    expect(unknown, 'Describe it in src/text/splitting-key.ts, so that a kept read of a book is dropped when it changes').toEqual([]);
  });
});
