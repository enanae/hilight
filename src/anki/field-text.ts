/**
 * What an Anki field says, as plain text, and the word a reader studied there. People write a word on a card in many
 * ways: "der Hund, -e", "to run (ran, run)", "食[た]べる", "casa / hogar", in colours, with a sound after it.
 */
import { primaryLanguage } from '../text/word-key';

const ENTITIES: Readonly<Record<string, string>> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", shy: '', zwnj: '', zwj: '' };

/** The field without its HTML, sounds and pictures; what stood on lines of its own is on lines of its own. */
export function plainText(html: string): string {
  return html
    .replace(/<(style|script|rt|rp)\b[^>]*>[\s\S]*?<\/\1>/giu, '')
    .replace(/<(?:br|\/?(?:div|p|li|ul|ol|tr|h\d))\b[^>]*>/giu, '\n')
    .replace(/<[^>]*>/gu, '')
    .replace(/\[(?:sound|anki):[^\]]*\]/gu, '')
    .replace(/\{\{c\d+::(.*?)(?:::[^}]*)?\}\}/gu, '$1')
    .replace(/&#(x?)([0-9a-f]+);/giu, (_, hex: string, digits: string) => fromCode(parseInt(digits, hex ? 16 : 10)))
    .replace(/&(\w+);/gu, (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole)
    .replace(/[^\S\n]+/gu, ' ')
    .replace(/ ?\n[\s\n]*/gu, '\n')
    .trim();
}

/** Text as a field of a card holds it: Anki reads fields as HTML, and {{…}} as the name of another field. */
export function asHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('{{', '{&#123;');
}

/** The field as HiLight would have written it: its text, with the word in bold and no other HTML. A file can come from anyone. */
export function onlyText(html: string): string {
  const [, before, word, after] = /^([^]*?)<b>([^]*?)<\/b>([^]*)$/u.exec(html) ?? [];
  if (word === undefined) return asHtml(plainText(html));
  return `${textAround(before!)}<b>${asHtml(plainText(word))}</b>${textAround(after!)}`;
}

/** Text beside the word in bold, with the spaces that part them. */
const textAround = (html: string): string => asHtml(`${/^\s/u.test(html) ? ' ' : ''}${plainText(html)}${/\S\s+$/u.test(html) ? ' ' : ''}`);

const fromCode = (code: number): string => (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '');

/** Kanji with its reading in brackets, as Anki's Japanese cards write it: 食[た]べる. The space before the kanji belongs to it. */
const FURIGANA = / ?([\p{Script=Han}々〆ヶ]+)\[[^\]]*\]/gu;
const BRACKETS = /\([^()]*\)|（[^（）]*）|\[[^[\]]*\]|【[^【】]*】|\{[^{}]*\}|<[^<>]*>/gu;
/** Marks inside a word that show its parts: auf·geben, an|nehmen. */
const INSIDE_WORD = /(?<=\p{L})[·|](?=\p{L})/gu;
/** What parts one word from the next on a card. A hyphen or a slash inside a word does not. */
const NEXT_WORD = /\n|\s*[,;、，；|=→]\s*|\s+[/–—-]\s*|\/|・|\s:\s|[:：]$/u;
/** Signs around a word: 〜的, "...", ¡hola!, *, a number for one of several words spelled alike. */
const AROUND = /^[\s\p{P}\p{S}〜～]+|[\s\p{P}\p{S}〜～\d¹²³]+$/gu;

/** What stands before a word on a card and is not the word: articles, "to", and "oneself" of a verb. */
const BEFORE: Readonly<Record<string, string>> = {
  de: 'der die das ein eine sich etw etwas jdn jdm',
  en: 'to a an the',
  es: 'el la los las un una unos unas',
  fr: "le la les l' un une des se s'",
  it: "il lo la i gli le l' un uno una un'",
  pt: 'o a os as um uma',
  nl: 'de het een zich',
  nb: 'en ei et å',
  da: 'en et at',
  sv: 'en ett att',
};

/** Korean cards show which particle goes with a verb: 을/를 끝내다. */
const KOREAN_PARTICLE_PAIR = /(?:^|\s)(?:을\/를|를\/을|이\/가|가\/이|은\/는|와\/과|과\/와)(?=\s)/gu;

const beforeWords = new Map(Object.entries(BEFORE).map(([language, words]) => [language, new Set(words.split(' '))]));

/** The first word or expression on the card, without what stands around it; empty when there is none. */
export function firstExpression(text: string, language: string): string {
  const whole = text.replace(FURIGANA, '$1').replace(BRACKETS, ' ').replace(INSIDE_WORD, '').replace(KOREAN_PARTICLE_PAIR, ' ');
  const first = whole.split(NEXT_WORD).map((part) => part.replace(AROUND, '').trim()).find((part) => part !== '') ?? '';
  return withoutArticle(first.replace(/\s+/gu, ' '), language);
}

function withoutArticle(expression: string, language: string): string {
  const before = beforeWords.get(primaryLanguage(language));
  if (!before) return expression;
  let rest = expression;
  for (;;) {
    const [, first, after] = /^([^\s'’]+(?:['’]|(?=\s)))\s*(.+)$/u.exec(rest) ?? [];
    if (!first || !after || !before.has(first.toLowerCase().replace('’', "'"))) return rest;
    rest = after;
  }
}

/** The word in bold in a sentence, where the card shows it so (HiLight's own cards do too): the only one, or null. */
export function boldWord(html: string): string | null {
  const bold = [...html.matchAll(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/giu)].map((match) => plainText(match[2]!));
  const [only] = bold;
  return bold.length === 1 && only && plainText(html).length > only.length ? only : null;
}
