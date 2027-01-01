/**
 * A definition and the explanation in brackets after it: "banana (fruit)", "time (the indefinite continued progress of
 * existence)". A short line, or a definition made of two words' definitions, shows the first and not the second.
 *
 * Pure.
 */

/**
 * The words a bracket that is part of a meaning is made of: where to (here, away, in), with whom or what (something,
 * a person), and the small words between ("of the"). A bracket of other words explains the meaning ("father
 * (parent)", "rooster (male chicken)") and is left out of a short line.
 */
const MEANING_WORDS = new Set([
  'here', 'there', 'away', 'back', 'up', 'down', 'in', 'out', 'off', 'on', 'over', 'to', 'at', 'of', 'from', 'into', 'onto', 'with',
  'for', 'by', 'as', 'about', 'around', 'along', 'through', 'upon', 'together', 'apart', 'again', 'much', 'more', 'not',
  'something', 'someone', 'somebody', 'somewhere', 'oneself', "one's", 'sth', 'sb', 'a', 'an', 'the', 'person', 'thing',
]);

/**
 * Whether a bracket is part of the meaning rather than an explanation of it: "(here)", "(a person)", "(of the)". Korean
 * 날아오다 is "to fly (here) (towards a destination)": without "(here)" it read "to fly", which is 날다 (Ane, 15 Dec 2026).
 */
export function isMeaningBracket(bracket: string): boolean {
  const words = bracket.replace(/^\(|\)$/gu, '').trim().split(/\s+/u);
  return words.length <= 3 && words.every((word) => MEANING_WORDS.has(word));
}

/**
 * A meaning split for Here's large type: the gloss itself, and the explanation in brackets after it, which Here
 * shows smaller ("time (the indefinite continued progress of existence…)": "time", "the indefinite…"). A short
 * bracket that is part of the meaning stays in the gloss ("to fly (here)").
 */
export function meaningParts(text: string): { gloss: string; explanation: string } {
  if (!text.endsWith(')')) return { gloss: text, explanation: '' };
  // The bracket the text ends with, from its own opening bracket.
  let depth = 0;
  let open = -1;
  for (let i = text.length - 1; i >= 0; i--) {
    if (text[i] === ')') depth++;
    else if (text[i] === '(' && --depth === 0) {
      open = i;
      break;
    }
  }
  if (open <= 0 || text[open - 1] !== ' ' || isMeaningBracket(text.slice(open))) return { gloss: text, explanation: '' };
  return { gloss: text.slice(0, open - 1).trimEnd(), explanation: text.slice(open + 1, -1) };
}
