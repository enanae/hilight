/**
 * Traditional Chinese text as a translation engine that learnt Simplified text reads it. The character table
 * (simplified.ts) leaves alone the characters that are also written so in Simplified text, or that have two Simplified
 * forms, because it also names the reader's saved words. Three of them are among the commonest of all: 於 "at", 麼 (in
 * 什麼 "what") and 著 (as after a verb). In 6,994 sentences from Taiwan's news and Wikipedia, 1,632 went to the engine
 * with one of these characters in it (25 Dec 2026); here each takes the form Simplified text writes.
 *
 * Pure.
 */
import { toSimplified } from '../text/simplified';

/** Characters with one Simplified form in nearly every word: the character, then its form. */
const ONE_FORM: ReadonlyMap<string, string> = new Map(
  ['於于', '麼么', '餘余', '徵征', '藉借', '託托', '夥伙', '諮咨', '菸烟', '鉅巨', '醣糖', '蘋苹', '鍾钟', '蒐搜', '噁恶', '摺折', '妳你', '牠它', '祂他'].map(
    (pair) => [...pair] as [string, string],
  ),
);
const LISTED = new RegExp(`[${[...ONE_FORM.keys()].join('')}]`, 'gu');

/** Characters whose Simplified form depends on the word they are in. */
const BY_WORD: readonly [RegExp, string][] = [
  // 著 is 着 after a verb and in 睡著, but itself where it is about writing or being known: 著作, 名著, 顯著.
  [/(?<![名原巨專专顯显昭卓編编論论遺遗譯译土合所拙])著(?![作名稱称者述書书有])/gu, '着'],
  // 乾 "dry" is 干; in 乾坤 and 乾隆 it is itself.
  [/乾(?![坤隆卦])/gu, '干'],
  // 計畫 "plan" is 计划, unlike 畫 "picture".
  [/(?<=[計策籌規企])畫/gu, '划'],
  // 瞭解 "understand" is 了解; 瞭望 "look out" is itself.
  [/瞭(?=解|然)/gu, '了'],
];

export function simplifiedForEngine(text: string): string {
  const byWord = BY_WORD.reduce((made, [character, form]) => made.replace(character, form), text);
  return toSimplified(byWord.replace(LISTED, (character) => ONE_FORM.get(character)!));
}
