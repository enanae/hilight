// @vitest-environment node
/**
 * The by-hand text check cleared the 2.1.0 release notes, and Ane then found slips in them by hand (18 Dec 2026):
 * things that act, things that own things, machine-sounding phrasing, and "Practise" beside "Practice". These are her
 * lines. The hints in tools/wording/patterns.mjs must flag every one, and must leave the rewrites that replaced them.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain .mjs tool with no types
import { lineHints, mixedSpellings } from '../../tools/wording/patterns.mjs';

const CAUGHT_BY_ANE = [
  'An update downloads only the parts of the app that changed, so it is quicker.',
  'A book opens on one loading page, then shows the finished page, without the text jumping about.',
  'Practice no longer offers two answers that could both be right.',
  "The word panel says what a verb's ending adds, such as the past or a question.",
  "With the phone held sideways, the buttons of Practice, Sort and a word's page sit in a column at the side.",
  "Chinese verb endings (了, 着, 过) show in the verb's row, and Japanese reading hints sit only over kanji.",
  'Arabic word forms are told apart by their vowels, and verbs have tables of their forms.',
  "Hear words read aloud with HiLight's own voices on devices that have none of their own.",
  'In a reading log, you can see the new words you met each time you read.',
  'If HiLight cannot start, a plain screen offers to try again or to save your words to a file.',
  // Ane, 28 Dec 2026: "safari is not an actor".
  'Safari can delete your 50 words.',
  'Your words in Safari are not moved here. Safari deletes them if you don’t open HiLight there for seven days.',
  'The browser may clear your words if you have not opened HiLight for a week.',
];

const REWRITES = [
  'When the app is updated, only the parts that changed are downloaded, so updates are quicker.',
  'When you open a book, you see one loading page, then the finished page, without the text jumping about.',
  'In Practice, you are no longer offered two answers that could both be right.',
  'In the word panel, you can see what the ending on a verb means, such as past tense or a question.',
  'Arabic words that are spelled the same but have different vowels are now told apart.',
  'If HiLight cannot start, you see a screen where you can try again or save your words to a file.',
  'If you don’t open HiLight in Safari for seven days, words saved there may be deleted.',
  'Words saved in Safari may be deleted if you don’t open HiLight for seven days.',
];

describe('wording hints flag what Ane caught by hand', () => {
  it.each(CAUGHT_BY_ANE)('flags: %s', (line) => {
    expect(lineHints(line)).not.toEqual([]);
  });

  it.each(REWRITES)('leaves the rewrite alone: %s', (line) => {
    expect(lineHints(line)).toEqual([]);
  });

  it('flags "Practise" and "Practice" in one text', () => {
    expect(mixedSpellings('- Practise a saved pattern.\n- Practice no longer offers two answers.')).toEqual(['Practise / Practice']);
    expect(mixedSpellings('- You can test yourself in Practice.')).toEqual([]);
  });
});
