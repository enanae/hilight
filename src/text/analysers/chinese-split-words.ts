/**
 * Two-part Chinese verbs printed apart (17 Dec 2026): 道了谢 "said thanks", 开了口 "spoke up", 拍了个马屁 "sucked
 * up to", 睡了一觉 "had a sleep". Many Chinese verbs are a verb and its object (道谢, 开口, 拍马屁), and the two
 * halves part for 了, 着, 过 or a measure word between them. The analyser cut each half as its own word, so the
 * reader saw 道 "road" and 谢 "thank" instead of 道谢; in modern web novels these were one in seven of the
 * Chinese grammar misses. Here the halves and what stands between them become one word, read as the word whole.
 *
 * Only these few words between, and only a whole word that the dictionary has as a verb and the word counts know well
 * (public/words/zh.txt.gz) are joined: 有了人 stays apart, since 有人 is no verb.
 *
 * The worker that cuts the text finds them (chinese-places.ts), as only it has the word counts and the dictionary: asked
 * on the page, where the counts are never loaded, this rule joined nothing in the app from 17 to 28 Dec 2026.
 */
import { shownSenses } from './pinyin';
import { entryOf, keyOf } from './chinese-words';
import type { WordCounts } from '../best-split';
import type { LinderaPiece, LinderaTokenizer, Placed } from './lindera';

/** What may stand between the two halves: an aspect word, a measure word, or "one" with a measure word. */
const BETWEEN = new Set(['了', '着', '著', '过', '過', '个', '個', '一', '一个', '一個', '了个', '了個', '一下', '一次', '一顿', '一頓']);

/** The most words that may stand between the halves (了 + 一个). */
const MOST_BETWEEN = 2;

/** How often the whole word must be found in the word counts' corpus of 87 million words to be joined. */
const LEAST_COUNT = 30;

/** First halves that make their own sense with 了 or a measure word after them (有了人, 是个人, 在了家). */
const NOT_FIRST = new Set(['有', '是', '在', '要', '会', '會', '能', '让', '讓', '叫', '给', '給', '像', '到', '得', '别', '別']);

/**
 * Second halves that are a direction or a result, not an object: 看了起来 "began to read" is no 看起来 "seems".
 * A verb with these after it gets its ending row instead (chinese-endings.ts).
 */
const NOT_SECOND = new Set([
  ...'来來去上下出进進回过過起完好到见見住掉走开開',
  ...['起来', '起來', '出来', '出來', '出去', '进来', '進來', '进去', '進去', '下来', '下來', '下去', '上来', '上來', '上去', '回来', '回來', '回去', '过来', '過來', '过去', '過去'],
]);

/** After 一 these count something, and are no object: 开一场演唱会 "hold a concert", 退一步 "take a step back". */
const COUNTS_AFTER_ONE = new Set([...'场場步句天次回点點声聲口手面家头頭把位题題']);
/** With 一 these are "the previous" and "the next": 上一位, 下一场. */
const NEXT_OR_LAST = new Set(['上', '下']);

/** The longest second half, in characters: 拍马屁's 马屁. */
const LONGEST_SECOND = 2;

/** The places of a text, each first half of a verb printed apart marked with the whole word and where it ends. */
export function markSplitWords(text: string, placed: readonly Placed[], tokenizer: LinderaTokenizer, list: WordCounts): Placed[] {
  const countOf = (word: string) => list.counts.get(keyOf(word)) ?? 0;
  const out: Placed[] = [];
  for (let i = 0; i < placed.length; i++) {
    const last = splitWordEnd(text, placed, i, countOf);
    const whole = last < 0 ? null : verbEntry(textOf(text, placed[i]!) + textOf(text, placed[last]!), tokenizer);
    out.push(whole ? { ...placed[i]!, whole, wholeEnd: placed[last]!.end } : placed[i]!);
  }
  return out;
}

const textOf = (text: string, { start, end }: Placed) => text.slice(start, end);

/** The index of the second half when a split verb starts at `start`, or -1. */
function splitWordEnd(text: string, placed: readonly Placed[], start: number, countOf: (word: string) => number): number {
  const first = textOf(text, placed[start]!);
  if ([...first].length !== 1 || NOT_FIRST.has(first)) return -1;
  const wordAt = (i: number) => (placed[i] && placed[i]!.start === placed[i - 1]!.end ? textOf(text, placed[i]!) : '');
  let at = start + 1;
  while (at - start - 1 < MOST_BETWEEN && BETWEEN.has(wordAt(at))) at++;
  const second = wordAt(at);
  if (at === start + 1 || !second || [...second].length > LONGEST_SECOND || NOT_SECOND.has(second) || second.startsWith(first)) return -1;
  if (wordAt(at - 1).endsWith('一') && COUNTS_AFTER_ONE.has(second)) return -1;
  if (NEXT_OR_LAST.has(first) && wordAt(start + 1).startsWith('一')) return -1;
  const count = countOf(first + second);
  // 着急 cut as 着 + 急 after a verb is the word 着急, not the verb's object.
  return count >= LEAST_COUNT && countOf(wordAt(at - 1) + second) < count ? at : -1;
}

/** The dictionary's entry for the word, where it has a verb's sense ("to meet"); null for any other. */
function verbEntry(word: string, tokenizer: LinderaTokenizer): LinderaPiece | null {
  const piece = entryOf(word, tokenizer);
  const senses = shownSenses((piece?.details.slice(7) ?? []).join(',').split('/'));
  return senses.some((sense) => /^(?:\([^)]*\) )?to /u.test(sense)) ? piece : null;
}
