/**
 * How well the app reads Japanese, Korean and Chinese text into words, measured on a Universal Dependencies test file
 * (hand-checked words and dictionary forms): the sentences go through the app's own tokenizer with the language's
 * analyser (tools/book-words.ts), and each word the reader can tap is compared with the treebank.
 *
 *   TOOL=measure-cjk npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-cjk.mjs <ja|ko|zh> <test.conllu> [--examples N] [--json out.json]
 *
 * What counts as one word differs between the treebanks and the app, so each language is compared with the unit that
 * matches how a reader sees words:
 *  - Japanese: the treebank's long words (LUW: 不快感, 挙げている's 挙げ), which the app may join further (a verb and its
 *    endings). A cut inside a long word is a split slip. The dictionary form is checked when the tapped word holds one
 *    content word: any of UniDic's spellings of it (挙げる and 上げる) counts.
 *  - Korean: the treebank's spaced words (eojeol) with their pieces (조약+에, 의하+어). The app's word in a spaced word
 *    should be its noun (조약), or its verb's stem with 다 (의하다).
 *  - Chinese: the treebank's words. A cut inside one is a split slip; a tapped word made of two treebank words is
 *    listed apart, as it is often still a dictionary word (一些).
 * Also counted: content words the reader cannot tap at all (taken as grammar words or names).
 */
import { writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { bookTokens } from './book-words';
import { isVocabulary, wordKey, type Token } from '../src/text/tokenizer';

interface GoldWord {
  form: string;
  start: number;
  end: number;
  lemmas: string[];
  upos: string;
  xpos: string;
  /** Japanese: true when this short word begins a long word. */
  luwStart: boolean;
}

interface Sentence {
  text: string;
  words: GoldWord[];
}

const CONTENT = new Set(['NOUN', 'VERB', 'ADJ', 'ADV']);

function readTreebank(path: string, language: string): Sentence[] {
  const sentences: Sentence[] = [];
  for (const block of readFileSync(path, 'utf8').split(/\n\n+/u)) {
    const text = /^# text = (.*)$/mu.exec(block)?.[1];
    if (!text) continue;
    const words: GoldWord[] = [];
    let at = 0;
    for (const line of block.split('\n')) {
      const cells = line.split('\t');
      if (cells.length < 10 || !/^\d+$/u.test(cells[0]!)) continue;
      const [, form, lemma, upos, xpos, , , , , misc] = cells as string[];
      const start = text.indexOf(form!, at);
      if (start < 0) break;
      at = start + form!.length;
      const lemmas = [lemma!];
      const prev = /PrevUDLemma=([^|]+)/u.exec(misc!)?.[1];
      if (prev) lemmas.push(prev);
      const unidic = /UnidicInfo=([^|]+)/u.exec(misc!)?.[1]?.split(',');
      if (unidic) lemmas.push(...[unidic[1], unidic[3], unidic[9]].filter((x): x is string => !!x));
      const luwStart = !/LUWBILabel=I/u.test(misc!);
      words.push({ form: form!, start, end: at, lemmas, upos: upos!, xpos: xpos!, luwStart });
    }
    sentences.push({ text: language === 'ko' ? text : text, words });
  }
  return sentences;
}

interface Placed {
  token: Token;
  start: number;
  end: number;
}

function placed(tokens: Token[]): Placed[] {
  let at = 0;
  return tokens.map((token) => {
    const start = at;
    at += token.text.length;
    return { token, start, end: at };
  });
}

/** Where words begin and end, by the unit the language is compared at. */
function boundaries(sentence: Sentence, language: string): Set<number> {
  const set = new Set<number>();
  sentence.words.forEach((word, i) => {
    if (language !== 'ja' || word.luwStart) set.add(word.start);
    const next = sentence.words[i + 1];
    if (language !== 'ja' || !next || next.luwStart) set.add(word.end);
  });
  return set;
}

/** Korean: the dictionary forms a reader would look a spaced word up under, from its pieces (조약+에 -> 조약). */
function koreanExpected(word: GoldWord): string[] {
  const pieces = word.lemmas[0]!.split('+');
  const tags = word.xpos.split('+');
  const out: string[] = [];
  let noun = '';
  let i = 0;
  for (; i < tags.length && /^(?:n|xsn|xp)/u.test(tags[i]!); i++) noun += pieces[i];
  if (noun) {
    out.push(noun, pieces[0]!);
    // A noun made a verb (공부+하 -> 공부하다).
    if (tags[i]?.startsWith('xsv') || tags[i]?.startsWith('xsm')) out.push(`${noun}${pieces[i]}다`);
    return out;
  }
  if (tags[0]!.startsWith('p')) {
    let stem = pieces[0]!;
    // A stem with a derivational piece (xsv, xsm) joins it.
    for (let j = 1; j < tags.length && /^xs/u.test(tags[j]!); j++) stem += pieces[j];
    return [`${stem}다`, `${pieces[0]}다`];
  }
  return [pieces[0]!];
}

function main(): Promise<void> | void {
  const args = process.argv.slice(2);
  const option = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const examples = Number(option('--examples') ?? 8);
  const jsonOut = option('--json');
  const [language, file] = args.filter((arg, i) => !arg.startsWith('--') && !args[i - 1]?.startsWith('--'));
  if (!language || !file) throw new Error('usage: measure-cjk <ja|ko|zh> <test.conllu>');
  const sentences = readTreebank(file, language).filter((s) => s.words.length);
  const textFile = `/tmp/measure-cjk-${language}.txt`;
  writeFileSync(textFile, sentences.map((s) => s.text).join('\n'));
  process.env.BOOK_TEXT = textFile;
  return run(language, sentences, examples, jsonOut);
}

async function run(language: string, sentences: Sentence[], examples: number, jsonOut: string | undefined) {
  const paragraphs = await bookTokens(language);
  if (paragraphs.length !== sentences.length) throw new Error(`${paragraphs.length} paragraphs for ${sentences.length} sentences`);
  const kinds = new Map<string, { count: number; examples: string[]; words: Map<string, number> }>();
  let tapped = 0;
  let content = 0;
  const note = (kind: string, word: string, context: string) => {
    const entry = kinds.get(kind) ?? { count: 0, examples: [], words: new Map() };
    entry.count++;
    entry.words.set(word, (entry.words.get(word) ?? 0) + 1);
    if (entry.examples.length < 400) entry.examples.push(context);
    kinds.set(kind, entry);
  };
  sentences.forEach((sentence, n) => {
    const tokens = placed(paragraphs[n]!);
    const edges = boundaries(sentence, language);
    const show = (start: number, end: number) => `${sentence.text.slice(Math.max(0, start - 8), start)}[${sentence.text.slice(start, end)}]${sentence.text.slice(end, end + 8)}`;
    for (const { token, start, end } of tokens) {
      if (!isVocabulary(token) || !/\p{L}/u.test(token.text)) continue;
      tapped++;
      const inside = sentence.words.filter((w) => w.start < end && w.end > start);
      const key = wordKey(token, language);
      const cut = !edges.has(start) || !edges.has(end);
      if (language === 'ko') {
        const word = inside[0];
        if (!word || inside.length > 1) {
          note('tapped word runs over a space', key, show(start, end));
          continue;
        }
        const expected = koreanExpected(word);
        if (!expected.includes(key)) note(`dictionary form differs (${word.xpos.split('+')[0]})`, `${key} ≠ ${expected[0]}`, `${show(start, end)}  app ${key}  treebank ${word.lemmas[0]} ${word.xpos}`);
        continue;
      }
      if (cut) {
        // Japanese: a cut between two short words of one long word (不快|感, 研究|する, 2004|年) is a matter of
        // convention more than a slip; a cut inside a short word is a slip.
        const shortEdges = new Set(sentence.words.flatMap((w) => [w.start, w.end]));
        const slip = !shortEdges.has(start) || !shortEdges.has(end);
        const pos = [...new Set(inside.map((w) => w.upos))].join('+');
        const kind = language === 'ja' && !slip ? `long word split at its short words (${pos})` : `cut inside a word (${pos})`;
        note(kind, token.text, `${show(start, end)}  treebank: ${inside.map((w) => w.form).join(' ')}`);
        continue;
      }
      const contentWords = inside.filter((w) => CONTENT.has(w.upos));
      if (language === 'zh') {
        if (inside.length > 1) note('two treebank words joined', token.text, `${show(start, end)}  treebank: ${inside.map((w) => `${w.form}/${w.upos}`).join(' ')}`);
        continue;
      }
      // Japanese: the dictionary form, where the tapped word holds one content word.
      if (contentWords.length === 1) {
        const word = contentWords[0]!;
        const before = inside.slice(0, inside.indexOf(word)).map((w) => w.form).join('');
        const fits = word.lemmas.some((lemma) => key === lemma || key === before + lemma);
        if (!fits) note(`dictionary form differs (${word.upos})`, `${key} ≠ ${word.lemmas[0]}`, `${show(start, end)}  app ${key}  treebank ${word.lemmas.join('/')}`);
      }
    }
    // Content words the reader cannot tap.
    const vocabulary = tokens.filter((p) => isVocabulary(p.token));
    for (const word of sentence.words) {
      if (!CONTENT.has(word.upos)) continue;
      content++;
      const covered = vocabulary.some((p) => p.start < word.end && p.end > word.start);
      if (!covered) {
        const hit = tokens.find((p) => p.start < word.end && p.end > word.start);
        const why = !hit ? 'no token' : hit.token.isName ? 'taken as a name' : hit.token.isGrammar ? 'taken as a grammar word' : hit.token.isSkipped ? 'skipped' : 'not a word';
        note(`content word not tappable: ${why}`, word.form, `${show(word.start, word.end)}  ${word.upos} ${word.lemmas[0]}`);
      }
    }
  });
  console.log(`${language}: ${sentences.length} sentences, ${tapped} tapped words, ${content} treebank content words`);
  const sorted = [...kinds].sort((a, b) => b[1].count - a[1].count);
  for (const [kind, entry] of sorted) {
    const base = kind.startsWith('content word') ? content : tapped;
    console.log(`\n${kind}: ${entry.count} (${((100 * entry.count) / base).toFixed(1)}%)`);
    const top = [...entry.words].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([w, c]) => `${w} ${c}`);
    console.log(`  most often: ${top.join(', ')}`);
    for (const example of entry.examples.slice(0, examples)) console.log(`  ${example}`);
  }
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(Object.fromEntries(sorted.map(([k, v]) => [k, { count: v.count, words: [...v.words].sort((a, b) => b[1] - a[1]), examples: v.examples }])), null, 1));
}

await main();
