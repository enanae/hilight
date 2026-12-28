// Hints for the by-hand text check (RULES.md rules 7 to 10). Each pattern only points at a line to read again; the
// reader decides. Used by compare.mjs (app text) and check-text.mjs (release notes, README, site pages, any file).
// The lines Ane caught by hand in the 2.1.0 release notes (18 Dec 2026) are the test cases in
// tests/guards/wording-patterns.test.ts: every one of them must be flagged.

const THINGS =
  'book|file|dictionary|setting|phone|device|word|phrase|page|share sheet|app|update|practice|panel|screen|list|' +
  'button|level|chapter|sentence|language|verb|ending|message|error|tab|card|voice|backup|copy|reader view|' +
  'browser|website|site|system|computer|laptop|server|program|internet';

// Browsers, systems, devices and websites that are named without "the" ("Safari deletes them", Ane 28 Dec 2026:
// "safari is not an actor"). Companies such as Apple, Google and GitHub are people, so they may act.
const NAMED_THINGS = 'Safari|Chrome|Firefox|Edge|iOS|iPadOS|Android|Windows|macOS|iPhone|iPad|Mac|Wiktionary';

const THING_VERBS =
  'say|says|said|tell|tells|told|want|wants|wanted|wait|waits|waited|waiting|answer|answers|answered|decide|decides|' +
  'decided|know|knows|knew|keep|keeps|kept|hand|hands|ask|asks|asked|open|opens|offer|offers|offered|download|' +
  'downloads|show|shows|sit|sits|send|sends|find|finds|let|lets|try|tries|need|needs|give|gives|look|looks|' +
  'remember|remembers|expect|expects|notice|notices|learn|learns|see|sees|delete|deletes|remove|removes|clear|' +
  'clears|erase|erases|store|stores|lose|loses|block|blocks|allow|allows|refuse|refuses|stop|stops';

// "can", "may" and so on before the verb: "Safari can delete", "the browser may clear".
const BEFORE_VERB = '(did not |does not |doesn\'t |didn\'t |no longer |now |also |only |still |can |cannot |can\'t |' +
  'may |might |will |would |could |should |sometimes |often )?';

// Old or banned words, matched as whole words. "line" is left to the reader,
// because a line of text is fine.
export const OLD_WORDS = [
  /\bquiet(er)?\b/i, /\bmeanings?\b/i, /\bsay it\b/i, /\bfootline\b/i, /\bshelf\b/i, /\bsitting\b/i,
  /\boff the path\b/i, /\bnot for me\b/i, /\bgive back\b/i, /\bword data\b/i, /\bdiary\b/i, /\bcopies\b/i,
  /\bstart page\b/i, /\bmet\b/i, /\bout of practice\b/i, /\bunmarked\b/i,
  /\bwhat leaves this device\b/i, /\bsay hello\b/i, /\bwhat changed\b/i, /\bin one go\b/i,
];
// Rule 7: a thing written as if it acts or has intentions ("A book opens", "Practice offers", "An update downloads").
export const THING_ACTS = new RegExp(
  `\\b(an?|the|this|that|your|its|each|every)\\s+(${THINGS})s?\\s+${BEFORE_VERB}(${THING_VERBS})\\b`,
  'i',
);
// A sentence that starts with the thing, with no article: "Practice no longer offers", "Practice offers".
export const THING_ACTS_AT_START = new RegExp(
  `(^|[.!?]\\s+|^[-*]\\s+)(${THINGS})s?\\s+${BEFORE_VERB}(${THING_VERBS})\\b`,
  'i',
);
// A named browser, system or website that acts, anywhere in the line: "Safari can delete your words".
// Case matters here, so that "edge" and "mac" in other senses are left alone.
export const NAMED_THING_ACTS = new RegExp(
  `\\b(${NAMED_THINGS})\\s+${BEFORE_VERB}(${THING_VERBS})\\b`,
);

// Rule 8: a thing that owns something ("a word's page", "the verb's row", "told apart by their vowels").
export const THING_OWNS = new RegExp(`\\b(${THINGS}|book|verb|word)'s\\b|\\b(${THINGS})s'\\s`, 'i');
// "its" and "their" usually point at a thing in reader text; read each to see whether a person owns it.
export const ITS_OR_THEIR = /\b(its|their|theirs)\b/i;

// Rule 9: phrasing that sounds machine-written. Each was caught in text that had already been cleared.
export const AI_PHRASES = [
  /\bof (its|their) own\b/i, // "devices that have none of their own"
  /\b(its|their|HiLight's) own\b/i, // "HiLight's own voices"
  /\bpicked out\b/i,
  /\bsit(s)? (in|on|over|only)\b/i, // "hints sit only over kanji"
  /\ba plain screen\b/i,
  /\bseamless(ly)?\b/i, /\beffortless(ly)?\b/i, /\bat a glance\b/i, /\bunder the hood\b/i, /\bjust works\b/i,
  /\bhome for\b/i, /\bdive (in|into)\b/i, /\bjourney\b/i, /\bunlock(s)?\b/i, /\bempower/i, /\bsupercharge/i,
  /\bquiet(ly|er)?\b/i, /\bgently\b/i,
];

// Rule 10: one spelling for one word in the same text. British "practise" (verb) beside "Practice" (the screen)
// reads as a slip, so HiLight writes "Practice" everywhere.
export const MIXED_SPELLINGS = [
  [/\bpractis(e|es|ed|ing)\b/i, /\bpractic(e|es)\b/i],
  [/\bcolor\b/i, /\bcolour\b/i],
  [/\borganiz/i, /\borganis/i],
];

/** The reasons a single line is worth reading again, as short labels; empty when nothing is flagged. */
export function lineHints(line) {
  const hints = [];
  if (OLD_WORDS.some((word) => word.test(line))) hints.push('old or banned word (rule 3 or 5)');
  const acts = [THING_ACTS, THING_ACTS_AT_START, NAMED_THING_ACTS];
  if (acts.some((pattern) => pattern.test(line))) hints.push('a thing acts (rule 7)');
  if (THING_OWNS.test(line)) hints.push('a thing owns something (rule 8)');
  else if (ITS_OR_THEIR.test(line)) hints.push('its/their: who owns it? (rule 8)');
  if (AI_PHRASES.some((pattern) => pattern.test(line))) hints.push('sounds machine-written (rule 9)');
  return hints;
}

/** Pairs of spellings that both appear in one text (rule 10), as "practise / Practice". */
export function mixedSpellings(text) {
  return MIXED_SPELLINGS.filter(([a, b]) => a.test(text) && b.test(text)).map(
    ([a, b]) => `${text.match(a)[0]} / ${text.match(b)[0]}`,
  );
}
