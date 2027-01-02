/**
 * Practice's options for small grammar words saved as words (particles, prepositions, articles, conjunctions,
 * pronouns), scanned over the real dictionaries as a reader gets them offline (public/dictionaries/, with HiLight's own
 * grammar senses first, as lookupWord gives them). Break test of 18 Dec 2026: a reader who saved に and で, or "in" and
 * "an", must never be offered one's meaning as a wrong answer for the other when both say "in, at".
 *
 * For each language the scan looks up its grammar words (src/dictionary/grammar-senses/<lang>.txt, the counted
 * prepositions, articles, conjunctions and pronouns of src/text/grammar/<lang>.txt, and Korean's particles), takes them
 * all as the reader's saved words, and runs Practice's own option picking over them:
 * - Recognise: the wrong meanings ofClass leaves for the word (all of them, not only the two drawn);
 * - Choose: the two other words unchangingOptions picks (a grammar word has no form table of its kind);
 * - Produce: the definition shown as the question.
 *
 * Run with SCAN=1 to print every problem found.
 */
import { gunzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { resetNetworkState } from '../src/dictionary/network';
import { downloadDictionary, useDictionaryStorage } from '../src/dictionary/offline-dictionary';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { shortMeaning, threeChoices, wholeMeaning } from '../src/practice/choices';
import { echoesWord, entryClass, ofClass, type ClassedOption } from '../src/practice/word-class';
import { choosesFromTables, choosesIn, kindOfClass, unchangingOptions } from '../src/practice/choose';
import type { DictionaryEntry } from '../src/types';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fs = await vi.importActual<{ readFileSync(path: string): Uint8Array; readFileSync(path: string, encoding: 'utf8'): string; existsSync(path: string): boolean }>('node:fs');
const BASE = 'http://test/hilight/dictionaries/';
const SHOW = process.env.SCAN === '1';

/** The site's dictionaries, served from public/, into a cache in memory. */
function serveSite() {
  const cache = new Map<string, Uint8Array>();
  useDictionaryStorage({
    base: BASE,
    open: async () =>
      ({
        match: async (url: string) => (cache.has(url) ? new Response(cache.get(url)! as BodyInit) : undefined),
        put: async (url: string, response: Response) => void cache.set(url, new Uint8Array(await response.arrayBuffer())),
        delete: async (url: string) => cache.delete(url),
        keys: async () => [...cache.keys()].map((url) => new Request(url)),
      }) as unknown as Cache,
    gunzip: async (bytes) => new TextDecoder().decode(gunzipSync(bytes)),
    fetch: async (url) => new Response(fs.readFileSync(`public/dictionaries/${url.slice(BASE.length)}`) as BodyInit),
  });
}

/** Korean particles a reader can meet standing alone, after a word written apart from its noun (korean-particles.ts). */
const KOREAN = '은 는 이 가 을 를 에 에서 에게 한테 의 도 로 으로 와 과 만 부터 까지 처럼 보다 이나 나 랑 이랑 하고 께';
/** The Chinese particles of the break test's brief. */
const CHINESE = '的 地 得 了 着 过 吗 呢 吧 把 被';

/** A language's grammar words: its own senses' words, its counted closed-class lists, and the brief's particles. */
function grammarWordsOf(language: string): string[] {
  const words = new Set<string>();
  const senses = `src/dictionary/grammar-senses/${language}.txt`;
  if (fs.existsSync(senses)) for (const line of fs.readFileSync(senses, 'utf8').split('\n')) if (line && !line.startsWith('#')) words.add(line.split('\t')[0]!);
  const counted = `src/text/grammar/${language}.txt`;
  if (fs.existsSync(counted))
    for (const line of fs.readFileSync(counted, 'utf8').split('\n')) {
      const [name, list] = line.split(':');
      if (['prepositions', 'articles', 'conjunctions', 'pronouns'].includes(name!)) for (const w of (list ?? '').trim().split(' ').filter(Boolean)) words.add(w.split('=')[0]!);
    }
  if (language === 'ko') for (const w of KOREAN.split(' ')) words.add(w);
  if (language === 'zh') for (const w of CHINESE.split(' ')) words.add(w);
  return [...words].filter((w) => w.length > 0).slice(0, 220);
}

/**
 * The meanings a gloss lists, as a reader reads them: split at commas, semicolons, slashes, colons and brackets, in
 * lower case, "to" before a verb left out. Two glosses that list one meaning the same are both right for it.
 */
function listed(gloss: string): Set<string> {
  return new Set(
    gloss
      .toLowerCase()
      .split(/[,;/:()[\]]+/u)
      .map((part) => part.trim().replace(/^to (?=\p{L}+\s)/u, '').trim())
      .filter((part) => /\p{L}/u.test(part)),
  );
}

const alsoRight = (option: string, senses: readonly string[]) => {
  const mine = listed(option);
  return senses.some((sense) => [...listed(sense)].some((meaning) => mine.has(meaning)));
};

const sensesOf = (entry: DictionaryEntry) => [...entry.definitions, ...(entry.lemmaDefinitions ?? [])].filter((d) => !d.formOf).map((d) => d.text);
/** Only brackets: "(marks the object)". */
const bracketed = (gloss: string) => /^\(.*\)$/u.test(gloss.trim());

interface Counts {
  words: number;
  recognise: number;
  recogniseAlsoRight: number;
  recogniseShownAlsoRight: number;
  recogniseShape: number;
  choose: number;
  chooseAlsoRight: number;
  produceGivenAway: number;
}

/** Words whose first sense the brief asks about: the one a card uses when its sentence's fit comes too late. */
const BRIEF = new Set([...CHINESE.split(' '), ...KOREAN.split(' '), 'は', 'が', 'を', 'に', 'で', 'へ', 'も', 'の', 'die', 'como', 'que', 'se', 'lo', 'la', 'og', 'å', 'som', 'det', 'der', 'das']);

const LANGUAGES = ['zh', 'ja', 'ko', 'es', 'de', 'nb', 'fr', 'it', 'pt', 'nl', 'sv', 'da', 'pl', 'ru', 'fi', 'tr', 'vi', 'th', 'hi', 'ar', 'en', 'id', 'uk'];
const found = new Map<string, Counts>();
const problems: string[] = [];

async function scan(language: string): Promise<Counts> {
  expect(await downloadDictionary(language)).toBe('done');
  const entries = new Map<string, DictionaryEntry>();
  for (const word of grammarWordsOf(language)) {
    const result = await lookupWord(language, word).catch(() => null);
    if (result?.ok) entries.set(word, result.entry);
  }
  const counts: Counts = { words: entries.size, recognise: 0, recogniseAlsoRight: 0, recogniseShownAlsoRight: 0, recogniseShape: 0, choose: 0, chooseAlsoRight: 0, produceGivenAway: 0 };
  const pool = new Map<string, ClassedOption>();
  for (const [word, entry] of entries) {
    const text = shortMeaning(entry, language);
    if (text) pool.set(word, { text, wordClass: entryClass(entry) });
  }
  for (const [word, entry] of entries) {
    const meaning = shortMeaning(entry, language);
    if (!meaning) continue;
    const senses = sensesOf(entry);
    // Recognise: every wrong meaning ofClass lets stand beside the word, and the two drawn each of three showings.
    const options = ofClass(
      entryClass(entry),
      [...pool].filter(([other]) => other !== word).map(([, option]) => option),
      [meaning, ...senses],
    ).filter((option) => option.toLowerCase() !== meaning.toLowerCase());
    const wrong = options.filter((option) => alsoRight(option, senses));
    if (wrong.length > 0) {
      counts.recogniseAlsoRight++;
      problems.push(`${language} Recognise ${word} "${meaning}": also right ${wrong.map((w) => `"${w}"`).join(', ')}`);
    }
    let shownWrong = false;
    let shape = false;
    for (let shown = 0; shown < 3; shown++) {
      const choices = threeChoices(meaning, options, word, new Set(), shown);
      if (!choices) continue;
      if (shown === 0) counts.recognise++;
      const others = choices.filter((c) => c !== meaning);
      if (others.some((c) => alsoRight(c, senses))) shownWrong = true;
      if (others.every((c) => bracketed(c) !== bracketed(meaning))) shape = true;
    }
    if (shownWrong) counts.recogniseShownAlsoRight++;
    if (shape) {
      counts.recogniseShape++;
      problems.push(`${language} Recognise shape ${word} "${meaning}"`);
    }
    // Choose: the definition shown, and the two other words; a word fits the gap and the definition when one of its senses does.
    const shown = wholeMeaning(entry, language);
    if (SHOW && BRIEF.has(word)) problems.push(`${language} first sense ${word}: ${entry.definitions[0]?.partOfSpeech} "${shown}"`);
    // Choose takes these options only where a grammar word has no form table of its kind (choose-card.ts).
    const unchanging = choosesIn(language) && (!choosesFromTables(language) || kindOfClass(entry.definitions[0]?.partOfSpeech) === 'other');
    const others = !unchanging ? null : unchangingOptions(word, language, { own: [...entries.keys()], book: [], definitionOf: (w) => (entries.get(w) ? shortMeaning(entries.get(w)!, language) : null), sensesOf: (w) => (entries.get(w) ? sensesOf(entries.get(w)!) : []), classOf: (w) => entries.get(w)?.definitions[0]?.partOfSpeech ?? null }, word, (w) => entries.get(w)?.definitions[0]?.partOfSpeech ?? null)?.map((option) => option.word);
    if (others && shown) {
      counts.choose++;
      const fitting = others.filter((other) => sensesOf(entries.get(other)!).some((sense) => alsoRight(sense, [shown])));
      if (fitting.length > 0) {
        counts.chooseAlsoRight++;
        problems.push(`${language} Choose ${word} "${shown}": ${fitting.map((o) => `${o} (${sensesOf(entries.get(o)!).join(' | ')})`).join(', ')}`);
      }
    }
    // Produce: a definition that is only the word itself shows it whole (withHidden), the answer given away. Practice
    // asks such a word at Remember only (echoesWord, cardOf in use-session-cards.ts), so a card that still asks by it counts.
    const remembersOnly = [shortMeaning(entry, language), shown].some((meaning) => meaning !== null && echoesWord(meaning, word));
    if (shown && !remembersOnly && [...listed(shown)].every((part) => part === word.toLowerCase())) {
      counts.produceGivenAway++;
      problems.push(`${language} Produce ${word} "${shown}"`);
    }
  }
  return counts;
}

beforeAll(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }),
  );
  vi.stubGlobal('navigator', { onLine: false });
  resetNetworkState();
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
  serveSite();
});

afterAll(() => {
  useDictionaryStorage(null);
  vi.unstubAllGlobals();
  console.table(Object.fromEntries(found));
  if (SHOW) console.log(problems.join('\n'));
});

describe('a Korean particle saved as a word', () => {
  // Cut off from its noun by a quote mark (“것”도), a particle is a word of its own that the reader can save; Practice
  // asked 도 as "province", 은 as "silver", 에서 as "Esau" (break test, 18 Dec 2026).
  it('is practised as the particle, at every step, also when the sentence fit comes too late', async () => {
    expect(await downloadDictionary('ko')).toBe('done');
    const shown: string[] = [];
    for (const particle of '은 는 가 을 를 에 에서 에게 의 도 와 과 로 으로 부터 까지 처럼'.split(' ')) {
      const result = await lookupWord('ko', particle);
      const first = result.ok ? result.entry.definitions[0] : undefined;
      shown.push(`${particle} ${first?.partOfSpeech}: ${first?.text}`);
    }
    expect(shown.filter((line) => !/ Particle: /u.test(line))).toEqual([]);
  });
});

describe('Practice options for grammar words, over the real dictionaries', () => {
  for (const language of LANGUAGES) {
    it(`never offers a wrong option that is also right (${language})`, async () => {
      const counts = await scan(language);
      found.set(language, counts);
      expect(counts.recogniseAlsoRight).toBe(0);
      expect(counts.produceGivenAway).toBe(0);
    }, 300_000);
  }
});
