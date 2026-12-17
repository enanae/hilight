/**
 * Two-part Chinese verbs printed apart (17 Dec 2026): 道了谢 "said thanks", 开了口 "spoke up", 拍了个马屁 "sucked
 * up to", 睡了一觉 "had a sleep". Many Chinese verbs are a verb and its object (道谢, 开口, 拍马屁), and the two
 * halves part for 了, 着, 过 or a measure word between them. The analyser cut each half as its own word, so the
 * reader saw 道 "road" and 谢 "thank" instead of 道谢; in modern web novels these were one in seven of the
 * Chinese grammar misses. Here the halves and what stands between them become one word, read as the word whole.
 *
 * Only a verb character as first half, only these few words between, and only a whole word the word counts
 * know well (public/words/zh.txt.gz) are joined: 有了人 stays apart, since 有 is no verb of this kind.
 */
import { normalizeWord, type Token } from '../tokenizer';
import { chineseScript } from '../chinese-script';
import { toSimplified } from '../simplified';
import { chineseWords, keyOf } from './chinese-words';

/** What may stand between the two halves: an aspect word, a measure word, or "one" with a measure word. */
const BETWEEN = new Set(['了', '着', '著', '过', '過', '个', '個', '一', '一个', '一個', '了个', '了個', '一下', '一次', '一顿', '一頓']);

/** The most words that may stand between the halves (了 + 一个). */
const MOST_BETWEEN = 2;

/** How often the whole word must be found in the word counts' corpus of 87 million words to be joined. */
const LEAST_COUNT = 100;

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

/** The longest second half, in characters: 拍马屁's 马屁. */
const LONGEST_SECOND = 2;

/** Join the two halves of each verb printed apart into one token, read as the whole word. */
export function joinSplitWords(tokens: Token[], isVerb: (character: string) => boolean): Token[] {
  const list = chineseWords();
  if (!list) return tokens;
  const joined: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const end = splitWordEnd(tokens, i, isVerb, (word) => list.counts.get(keyOf(word)) ?? 0);
    if (end < 0) {
      joined.push(tokens[i]!);
      continue;
    }
    joined.push(wholeWord(tokens.slice(i, end + 1)));
    i = end;
  }
  return joined;
}

/** The index of the second half when a split verb starts at `start`, or -1. */
function splitWordEnd(tokens: readonly Token[], start: number, isVerb: (character: string) => boolean, countOf: (word: string) => number): number {
  const first = tokens[start]!;
  if (!first.isWord || [...first.text].length !== 1 || NOT_FIRST.has(first.text) || !isVerb(first.text)) return -1;
  let at = start + 1;
  while (at < tokens.length && at - start - 1 < MOST_BETWEEN && tokens[at]!.isWord && BETWEEN.has(tokens[at]!.text)) at++;
  const second = tokens[at];
  if (at === start + 1 || !second?.isWord || [...second.text].length > LONGEST_SECOND || NOT_SECOND.has(second.text) || second.text.startsWith(first.text)) return -1;
  const count = countOf(first.text + second.text);
  // 着急 cut as 着 + 急 after a verb is the word 着急, not the verb's object.
  return count >= LEAST_COUNT && countOf(tokens[at - 1]!.text + second.text) < count ? at : -1;
}

/** One token for the halves and what stands between them, saved and looked up as the whole word. */
function wholeWord(parts: readonly Token[]): Token {
  const word = parts[0]!.text + parts[parts.length - 1]!.text;
  const saved = chineseScript() === 'traditional' ? word : toSimplified(word);
  return { text: parts.map((part) => part.text).join(''), isWord: true, lemma: normalizeWord(saved, 'zh'), lookup: word };
}
