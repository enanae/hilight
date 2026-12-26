/**
 * Words that are "what" or "how" in a question and "that" or "as, like" inside a sentence: Russian что, Italian come,
 * German wie. Their first definition is the one for inside a sentence, so "Wie geht es dir?" (how are you?) showed "as,
 * like" and "Что ты делаешь?" (what are you doing?) showed "that" (26 Dec 2026).
 */
import { grammarLists } from './grammar-lists';
import { primaryLanguage } from './word-key';

/** The class of such a word where it asks: its own definitions that begin with "what", "how" or "why" (sense-fit.ts). */
export const QUESTION_WORD = 'question word';

interface QuestionWords {
  asking: ReadonlySet<string>;
  /** Words that may stand before it at the start: "And how are you?" */
  opening: ReadonlySet<string>;
  /** Whether it is "what" or "how" in an exclamation too: "Che bello!" */
  exclaims: boolean;
  /** Set where the start of a question tells nothing ("Hvor bor du?", where do you live?). */
  asksOnlyThere?: true;
  /** Where else it asks, in a sentence of any kind. */
  asksAlso?: (before: string, word: string, after: string, lang: string) => boolean;
}

const words = (text: string): ReadonlySet<string> => new Set(text.split(' '));
const of = (asking: string, opening: string, exclaims = true): QuestionWords => ({ asking: words(asking), opening: words(opening), exclaims });

const STARTS_SENTENCE = /(?:^|[.!?…]["»”']?\s)\s*["«„“—–-]*\s*$/u;
const INFINITIVE_NEXT = /^\s+(?:не\s+)?(?!(?:мать|пять|девять|десять|знать|діти)(?!\p{L}))\p{L}*(?:[аяиеуы]ть|[йд]ти|ести|[аяиіуе]ти)(?:ся|сь)?(?!\p{L})/u;
/** Joined with these the word asks nothing: "так как" (since), "прежде чем" (before). */
const JOINS_WITH = words('так тем того прежде перед раньше');
const LAST_WORD = /([\p{L}\p{M}]+)\s+$/u;
/** Russian and Ukrainian: "Что делать" (what to do), "ни о чем" (about nothing), and что at the start of a sentence. */
const asksInRussian: QuestionWords['asksAlso'] = (before, word, after, lang) => {
  const last = LAST_WORD.exec(before)?.[1]?.toLowerCase();
  if (last !== undefined && JOINS_WITH.has(last)) return false;
  if (word === 'как' || word === 'як') return INFINITIVE_NEXT.test(after);
  if (word !== 'что' && word !== 'що' && word !== 'чем' && word !== 'чим') return false;
  return ((word === 'что' || word === 'що') && STARTS_SENTENCE.test(before)) || (last !== undefined && grammarLists(lang).has('prepositions', last));
};

/** Danish and Norwegian hvor before a measure: "Hvor gammel er du?" (how old), else it is "where". */
const MEASURES = words(
  'mange mye mykje meget lenge længe langt lang lange stor stort store ofte tit godt gammel gammelt gamle høy høyt høj højt dyr dyrt viktig viktige vigtig vigtigt tidlig tidligt sent sen fort hurtig hurtigt raskt tung tungt bred bredt dyp dypt dyb dybt lite lidt liten lille varm varmt kald kaldt kold koldt sterk stærk alvorlig alvorligt vanskelig vanskeligt svært lett let få',
);
const NEXT_WORD = /^\s+([\p{L}\p{M}]+)/u;
const asksHowMuch: QuestionWords['asksAlso'] = (_before, _word, after) => MEASURES.has(NEXT_WORD.exec(after)?.[1]?.toLowerCase() ?? '');

const QUESTION_WORDS: Readonly<Record<string, QuestionWords>> = {
  ru: { ...of('что как чем', 'а и ну но да вот'), asksAlso: asksInRussian },
  uk: { ...of('що як чим який яка яке які', 'а і й та ну але'), asksAlso: asksInRussian },
  da: { ...of('hvor', ''), asksOnlyThere: true, asksAlso: asksHowMuch },
  nb: { ...of('hvor', ''), asksOnlyThere: true, asksAlso: asksHowMuch },
  de: of('wie', 'und aber oder na ja also'),
  it: of('che come perché', 'e ed ma o'),
  pt: of('que como', 'e mas ou a'),
  // Not in an exclamation: "Que la fête commence !", let the party begin.
  fr: of('que qui', 'et mais ou', false),
};

const SINCE_LAST_MARK = /(^|[^\p{L}\p{M}\p{N}\s'’-]|\s[-–—]\s)\s*([\p{L}\p{M}\p{N}\s'’-]*)$/u;
/** A quotation closed inside the sentence starts nothing: 'una "valanga di soldi" [che] ti cade addosso?' */
const CLOSED_QUOTE = /(?<=[\p{L}\p{N},])["»”“]+(?=\s)/gu;
const ASKS = /^[^.!?…]*\?/u;
const ASKS_OR_EXCLAIMS = /^[^.!?…]*[?!]/u;

/** Whether `printed`, between `before` and `after`, asks something. */
export function isQuestionWord(before: string, lang: string, printed: string, after: string): boolean {
  const language = primaryLanguage(lang);
  const known = QUESTION_WORDS[language];
  if (!known?.asking.has(printed.toLowerCase())) return false;
  if (known.asksAlso?.(before, printed.toLowerCase(), after, lang)) return true;
  if (known.asksOnlyThere) return false;
  const [, mark = '', since = ''] = SINCE_LAST_MARK.exec(before.replace(CLOSED_QUOTE, '')) ?? [];
  if (mark === ',' || !opensQuestion(since.trim().toLowerCase(), lang, known)) return false;
  return (known.exclaims ? ASKS_OR_EXCLAIMS : ASKS).test(after);
}

function opensQuestion(wordsBefore: string, lang: string, { opening }: QuestionWords): boolean {
  return wordsBefore === '' || opening.has(wordsBefore) || grammarLists(lang).has('prepositions', wordsBefore);
}
