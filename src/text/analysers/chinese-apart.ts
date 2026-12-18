/**
 * Words the counts would join that a grammar frame around them needs apart (18 Dec 2026). The counts keep
 * 对我来说 "as far as I'm concerned", 把门 "to guard a door", 想来 "presumably" and 过头 "overdone" whole, so the
 * reader saw no 对……来说, no 把 + object + verb, no ……来……去 and no verb turning the head. In 默读 these were the
 * misses no grammar pattern could fix, because the words a pattern looks for were never cut out.
 *
 * Each check takes the characters of a run of Chinese and a word from `from` to `to` (not included).
 */

/** 对 + a person or thing + 来说, printed as one word (对我来说): 对……来说 needs its three parts. */
function frameOfDuiLaishuo(word: string): boolean {
  return word.length > 2 && /^[对對]/u.test(word) && /(来说|來說)$/u.test(word);
}

/** What 把 takes as its object in words that are also nouns of their own: 把门 关上, 把手 伸出来 (把手 "handle"). */
const BA_OBJECTS = new Set([...'门門手头頭脸臉嘴眼脚腳']);

/** Words before 把手 or 把门 that make it the noun "handle" or "gatekeeper": 门的把手, 一个把手. */
const BEFORE_NOUN = new Set([...'的个個这這那一']);

/** 把 before an object that is the start of a longer word (把 门帘, 把 手心) is left to the counts. */
function baBeforeObject(characters: readonly string[], from: number, word: string, isWord: (word: string) => boolean): boolean {
  const object = [...word][1];
  if ([...word].length !== 2 || word[0] !== '把' || !object || !BA_OBJECTS.has(object) || BEFORE_NOUN.has(characters[from - 1] ?? '')) return false;
  return !isWord(object + (characters[from + 2] ?? ''));
}

/** X来 in X来X去 (想来想去 "thought it over and over"): the frame is the verb said twice around 来 and 去. */
function backAndForth(characters: readonly string[], from: number, to: number): boolean {
  const word = characters.slice(from, to);
  return word.length === 2 && /[来來]/u.test(word[1]!) && characters[to] === word[0] && /[去]/u.test(characters[to + 1] ?? '');
}

/** A direction and a body part after a verb that moves it (转 过头 "turned his head", 弯 下腰 "bent down"). */
const MOVED_PARTS = new Set(['过头', '過頭', '过身', '過身', '过脸', '過臉', '下腰', '下头', '下頭']);
const MOVING_VERBS = new Set([...'转轉扭弯彎侧側低别別偏背回']);

function partMovedByVerb(characters: readonly string[], from: number, word: string): boolean {
  return MOVED_PARTS.has(word) && MOVING_VERBS.has(characters[from - 1] ?? '');
}

/** Whether characters from `from` to `to` must not be read as one word here; `isWord` says whether a word is a known word. */
export function keptApart(characters: readonly string[], from: number, to: number, isWord: (word: string) => boolean = () => false): boolean {
  if (to - from < 2) return false;
  const word = characters.slice(from, to).join('');
  return frameOfDuiLaishuo(word) || baBeforeObject(characters, from, word, isWord) || backAndForth(characters, from, to) || partMovedByVerb(characters, from, word);
}
