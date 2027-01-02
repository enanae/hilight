/**
 * What the card of a grammar pattern says in a language's text: every pattern with words inside it (a gap), with the
 * English the app's own translation engine gives for those words where they stand (PatternCard.tsx). Written for the
 * card that read "neither [corners not filled dirt] nor" (25 Dec 2026): run it before and after a change to how a gap
 * is filled, in every language with patterns.
 *
 *   npm run kiwi-model            (Korean only)
 *   TOOL=measure-pattern-cards npx rolldown -c tools/rolldown-tool.config.mjs
 *   node /tmp/measure-pattern-cards.mjs fi <text file, a paragraph a line> <folder of the pair's models> <out.jsonl> [--each 6] [--most 250]
 *
 * A gap of one word that the translation does not fill gets that word's own definition in the app, which is not looked up
 * here: the line then shows the definition unfilled. One JSON line a card. At most `--each` cards of one pattern, so that a common one does not hide the rest.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { lookUpForms } from '../src/forms/registry';
import { joinTables, parseFormTable } from '../src/forms/table';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { formsForPatterns, parsePatterns, patternsIn, type GrammarPattern, type PatternWord } from '../src/phrases/grammar-patterns';
import { holdsStop } from '../src/text/sentence-stops';
import { wordKey, type Token } from '../src/text/tokenizer';
import { loadVietnameseWords } from '../src/text/vietnamese-words';
import { bookTokens } from './book-words';
import { withoutLooseEnds } from '../src/phrases/gap-english';
import { fillDefinition, inDefinition, unfilledDefinition } from '../src/phrases/pattern-filling';
import { markedRun, markedSentence, withoutTags } from '../src/translate/marked';
import { asEngineReadsIt } from '../src/translate/model-text';

const option = (name: string, otherwise: number) => {
  const at = process.argv.indexOf(name);
  return at < 0 ? otherwise : Number(process.argv[at + 1]);
};

/** The language's dictionary forms of a printed word, from its tables on disk. */
function formTable(language: string): (word: string) => readonly string[] {
  const index = JSON.parse(readFileSync('public/forms/tables.json', 'utf8')) as { languages: Record<string, { files: { path: string }[] }> };
  const tables = (index.languages[language]?.files ?? []).map((file) => parseFormTable(gunzipSync(readFileSync(`public/forms/${file.path}`)).toString('utf8')));
  let usual: ReadonlyMap<string, string> = new Map();
  try {
    usual = parseUsualForms(readFileSync(`src/forms/usual/${language}.txt`, 'utf8'));
  } catch {
    // No usual words for the language.
  }
  const table = tables.length ? tableInUse(joinTables(tables), language, usual) : null;
  return (word) => (table && lookUpForms(table, language, word)?.candidates) ?? [];
}

async function main(): Promise<void> {
  const [language, text, models, out] = process.argv.slice(2);
  if (!language || !text || !models || !out) throw new Error('usage: measure-pattern-cards <lang> <text file> <models folder> <out.jsonl>');
  const each = option('--each', 6);
  const most = option('--most', 250);
  process.env.BOOK_TEXT = text;
  if (language === 'vi') await loadVietnameseWords();
  const patterns = parsePatterns(readFileSync(`src/phrases/patterns/patterns-${language}.txt`, 'utf8'));
  const candidates = formTable(language);
  // Read from the folder, not bundled: the engine finds its files beside itself.
  const { loadTranslator } = (await import(pathToFileURL('tools/translation-engine.mjs').href)) as typeof import('./translation-engine.mjs');
  const { translate } = await loadTranslator(language, 'en', models);
  const said = new Map<string, number>();
  const cards: string[] = [];
  for (const tokens of await bookTokens(language)) {
    if (cards.length >= most) break;
    for (const card of cardsIn(tokens, language, patterns, candidates)) {
      const before = said.get(card.pattern.shown) ?? 0;
      if (before >= each || cards.length >= most) continue;
      said.set(card.pattern.shown, before + 1);
      const fillings = gapsInSentence(card).map(([before, gap, after]) => {
        const html = translate([asEngineReadsIt(markedSentence(before, gap, after), language)], true)[0]!;
        return withoutLooseEnds(inDefinition(markedRun(html) ?? '', withoutTags(html)));
      });
      const filled = fillDefinition(card.pattern.definition, fillings);
      const line = (filled ?? unfilledDefinition(card.pattern.definition)).parts.map((part) => ('gap' in part ? `[${part.gap}]` : part.text)).join('');
      cards.push(JSON.stringify({ pattern: card.pattern.shown, sentence: sentenceOf(card), words: card.pieces.map((piece) => piece.text).join(''), filled: filled !== null, line }));
    }
  }
  writeFileSync(out, `${cards.join('\n')}\n`);
  console.log(`${language}: ${cards.length} cards of ${said.size} patterns`);
}

interface Card {
  pattern: GrammarPattern;
  /** The sentence before the pattern and after it. */
  before: string;
  after: string;
  pieces: { text: string; own: boolean }[];
}

const textOf = (pieces: Card['pieces']): string => pieces.map((piece) => piece.text).join('');
const sentenceOf = (card: Card): string => card.before + textOf(card.pieces) + card.after;

/** Each gap with the sentence before and after it. */
const gapsInSentence = ({ before, pieces, after }: Card): [string, string, string][] =>
  pieces.flatMap((piece, i): [string, string, string][] => (piece.own ? [] : [[before + textOf(pieces.slice(0, i)), piece.text, textOf(pieces.slice(i + 1)) + after]]));

/** The cards of the patterns in one paragraph, cut as the page cuts them (patternPiecesBetween in expression-here.ts). */
function* cardsIn(tokens: readonly Token[], language: string, patterns: readonly GrammarPattern[], candidates: (word: string) => readonly string[]): Generator<Card> {
  const starts: number[] = [];
  let length = 0;
  for (const token of tokens) {
    starts.push(length);
    length += token.text.length;
  }
  const text = tokens.map((token) => token.text).join('');
  const wordAt = tokens.flatMap((token, i) => (token.isWord ? [i] : []));
  const from = (k: number) => starts[wordAt[k]!]!;
  const to = (k: number) => from(k) + tokens[wordAt[k]!]!.text.length;
  const words: PatternWord[] = wordAt.map((i, k) => {
    const printed = tokens[i]!.text;
    return { printed, forms: formsForPatterns(wordKey(tokens[i]!, language), printed, language, (word) => candidates(word)[0] ?? word, candidates), before: k === 0 ? '' : text.slice(to(k - 1), from(k)) };
  });
  for (const at of patternsIn(words, patterns)) {
    let first = at.first;
    while (first > 0 && !holdsStop(words[first]!.before)) first--;
    let last = at.last;
    while (last < words.length - 1 && !holdsStop(words[last + 1]!.before)) last++;
    const pieces: Card['pieces'] = [];
    for (let k = at.first; k <= at.last; ) {
      const own = at.own.includes(k);
      let stop = k;
      while (stop < at.last && at.own.includes(stop + 1) === own) stop++;
      pieces.push({ text: text.slice(from(k), to(stop)), own });
      if (stop < at.last) pieces.push({ text: text.slice(to(stop), from(stop + 1)), own: true });
      k = stop + 1;
    }
    if (pieces.some((piece) => !piece.own)) yield { pattern: at.pattern, before: text.slice(from(first), from(at.first)), pieces, after: text.slice(to(at.last), to(last)) };
  }
}

main().then(
  () => process.exit(),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
