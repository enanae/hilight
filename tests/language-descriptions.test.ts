/**
 * The descriptions in src/languages/: every language the app offers has one, and the languages it does not offer keep
 * the few facts their books need.
 */
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../src/app/languages';
import { descriptionOf } from '../src/languages/all';
import { MOST_LANGUAGES } from '../src/languages/most-languages';
import { readingDescriptionOf } from '../src/languages/reading/all';
import { MOST_LANGUAGES_READING } from '../src/languages/reading/most-languages';
import { capitalisesNouns, isRightToLeft, writtenWithoutSpaces } from '../src/languages/writing';

/**
 * The languages that rely on the answer of most languages (most-languages.ts in src/languages/ and in src/languages/reading/), by question. For a new
 * language, answer each question here: add its code where the shared answer is right for it, or answer in its own file.
 */
const RELY_ON_THE_SHARED_ANSWER: Record<string, string> = {
  'writing.twoSetsOfCharacters': 'ar da de en es fi fr hi id it ja ko nb nl pl pt ru sv th tr uk vi',
  'writing.readingAboveCharacters': 'ar da de en es fi fr hi id it ko nb nl pl pt ru sv th tr uk vi',
  'writing.capitalsInLongNames': 'ar da de fi fr hi id ja ko nb pl ru sv th tr uk vi zh',
  'dictionaryForm.olderSpellings': 'ar de en es fi fr hi id it ja ko nl pl pt ru sv th tr uk vi zh',
  'phrases.pronounForSeveral': 'ar da en es fi fr hi id it ja ko nb pl pt ru sv th tr uk vi zh',
  'dictionaryForm.genitiveS': 'ar de es fi fr hi id it ja ko nl pl pt ru th tr uk vi zh',
  'wordPage.nameEndings': 'ar da de en es fi fr hi id it ja ko nb nl pt sv th tr vi zh',
  'wordPage.smallWordsAfterHyphen': 'ar da de en es fi fr hi id it ja ko nb nl pl pt sv th tr vi zh',
  'wordPage.historyThroughCharacters': 'ar da de en es fi fr hi id it nb nl pl pt ru sv th tr uk vi',
  'wordPage.familyWordsForYou': 'ar da de en es fi fr hi id it ja ko nb nl pl pt ru sv th tr uk zh',
  'dictionaryForm.askedForAForm': 'ar en es fr hi it ja pl pt ru th uk vi zh',
  'dictionaryForm.declinedParticiples': 'ar da de en es fr hi id it ja ko nb nl pt sv th tr vi zh',
  'dictionaryForm.agreeingParticiples': 'ar da de en es fi hi id ja ko nb pl ru sv th tr uk vi zh',
  'dictionaryForm.lastVerb': 'ar da de en es fi fr hi id it nb nl pl pt ru sv th tr uk vi zh',
  'dictionaryForm.joinedPronouns': 'ar da de en fi fr hi id ja ko nb nl pl ru sv th tr uk vi zh',
  'writing.savedSpelling': 'da de en es fi fr hi id it ja ko nb nl pl pt sv vi zh',
  'writing.bookFont': 'da de en es fi fr id it nb nl pl pt ru sv tr uk vi',
  'writing.spacesBetweenWords': 'ar da de en es fi fr hi id it ko nb nl pl pt ru sv tr uk vi',
  'writing.nounsHaveCapitals': 'ar da en es fi fr hi id it ja ko nb nl pl pt ru sv th tr uk vi zh',
  'writing.quotationMarks': 'ar da de en es fi fr hi id it ko nb nl pl pt ru sv th tr uk vi',
  'writing.wordsUnlikeNeighbour': 'ar de en es fi fr hi id it ja ko nl pl pt ru sv th tr uk vi zh',
  'writing.markSideInVerticalText': 'ar da de en es fi fr hi id it ko nb nl pl pt ru sv th tr uk vi',
  'words.needsLanguagePack': 'ar da de en es fi fr hi id it nb nl pl pt ru sv th tr uk vi',
  'words.hyphenJoins': 'ar da de en fi hi it ja ko nb nl pl sv th tr vi zh',
  'words.suggestNames': 'ar da de en es fi fr hi id it ja ko nb nl pl pt ru sv th tr uk vi',
  'definitions.secondNameOnWiktionary': 'ar da de en es fi fr hi id it ja ko nl pl pt ru sv th tr uk vi zh',
  'definitions.askForPageAtOnce': 'ar da en fi fr hi id it ja nb nl pl pt ru sv th tr uk vi',
  'phrases.manyShortWords': 'ar da de en es fi fr hi id it nb nl pl pt ru sv th tr uk vi',
  'wordPage.articles': 'ar en fi hi id ja ko pl ru th tr uk vi zh',
  'wordPage.measureWords': 'ar da de en es fi fr hi it nb nl pl pt ru sv tr uk',
  'wordPage.wholeSentenceInPanel': 'ar da de en es fi fr hi id it ko nb nl pl pt ru sv th tr uk vi',
  'wordPage.particlesJoinTheWordBefore': 'ar da de en es fi fr hi id it ko nb nl pl pt ru sv th tr uk vi zh',
  'practice.wordsNeverChange': 'ar da de en es fi fr hi it ja ko nb nl pl pt ru sv tr uk',
  'practice.infinitiveAsNoun': 'ar da de en fi hi id ja ko nb nl pl ru sv th tr uk vi zh',
  'practice.nounsHaveGender': 'ar da de es fr hi it nb nl pl pt ru sv uk',
  'practice.startsThatChangeWordBefore': 'ar da de es fi hi id ja ko nb nl pl pt ru sv th tr uk vi zh',
  'offered.fewBooksOnGutenberg': 'da de en es fi fr it ja nb nl pl pt ru sv zh',
  'writing.rightToLeft': 'da de en es fi fr hi id it ja ko nb nl pl pt ru sv th tr uk vi zh',
  'definitions.searchFindsForm': 'da en es fr id it ja ko nl pt sv th uk vi zh',
  'words.joinedByApostrophe': 'da de en fi id nb nl pl pt ru sv tr uk vi',
  'words.startWithApostrophe': 'da de en fi fr id it nb pl pt ru sv tr uk vi',
  'words.smallWordsInNames': 'da de en fi id nb pl ru sv tr uk vi',
  'practice.chooseForm': 'da de en es fi fr hi it nb nl pl pt ru sv uk',
  'dictionaryForm.separateParticles': 'ar en es fi fr hi id it ja ko pl pt ru th tr uk vi zh',
  'dictionaryForm.joinedWords': 'ar en es fr hi id it ja pl pt ru th tr uk vi zh',
  'phrases.participleAfterHelpingVerb': 'ar de en fi hi id ja ko nl pl ru th tr uk vi zh',
  'phrases.commonestWords': 'da fi hi id it ja ko nl pl pt ru sv th tr uk vi zh',
  'writing.alphabet': 'da de en es fi fr id it nb nl pl pt sv tr vi',
  'writing.ownLetters': 'ar da de en es fi fr hi id it ko nb nl pl pt sv th tr vi zh',
  'words.afterDividing': 'ar da de en es fi hi id it ko nb nl pl pt ru sv tr uk zh',
  'words.smallerWords': 'ar da de en es fi fr hi id it ko nb nl pl pt ru sv tr uk vi',
  'words.sentenceEndsWithSpace': 'ar da de en es fi fr hi id it ja ko nb nl pl pt ru sv tr uk vi zh',
  'words.titlesWithFullStop': 'ar fi hi id ja ko pl ru sv th tr uk vi zh',
  'writing.shortVowelsLeftOut': 'da de en es fi fr hi id it ja ko nb nl pl pt ru sv th tr uk vi zh',
  'dictionaryForm.otherSpellings': 'da de en es fi fr id it ja ko nb nl pl pt sv th tr uk vi zh',
  'dictionaryForm.missingFromTable': 'ar da de en es fi fr hi it ja ko nb nl pl pt ru sv th vi zh',
  'definitions.adjectives': 'ar de fi hi id ja ko th tr vi zh',
  'definitions.articleNotPronoun': 'ar da de en fi hi id ja ko nb nl pl ru sv th tr uk vi zh',
  'definitions.determinersBeforeNoun': 'ar da de en es fi hi id it ja ko nb nl pl pt ru sv th tr uk vi zh',
  'definitions.nounLikeNumber': 'ar da de en es fi fr hi id it ja ko nl pl pt ru sv th tr uk vi zh',
  'definitions.infinitiveAfter': 'ar da de es fi fr hi id it ja ko nb nl pl pt ru sv th tr uk vi zh',
  'definitions.nounsForActs': 'da de en es fi fr hi id it ja ko nb nl pl pt ru sv th tr uk vi zh',
  'phrases.notThisPhrase': 'ar id ja ko ru th tr uk zh',
  'phrases.patternEndsInsideWord': 'ar da de en es fi fr hi id it ko nb nl pl pt ru sv th tr uk vi zh',
  'wordPage.besideTheWord': 'da en es fi fr hi id it ja nb nl pt ru sv th tr uk vi zh',
  'wordPage.comparison': 'ar es fr hi id it ja ko pt th tr vi zh',
  'wordPage.saidTwice': 'ar da de en es fi fr hi id it ja ko nb nl pl pt ru sv th tr uk',
  'offered.formExample': 'ar en fi hi id ja ko pl ru th tr uk vi zh',
  'words.surelyNames': 'ar da de es fi fr hi id it ja ko nb nl pl pt ru sv th tr uk vi zh',
};

const NOT_OFFERED = ['lb', 'he', 'fa', 'ur', 'yi', 'ps', 'ckb', 'dv', 'lo', 'km', 'my', 'la', 'xx'];
/** What each language's own two files say, by its code. */
const SOURCES: Record<string, string> = {};
for (const text of Object.values(import.meta.glob<string>('../src/languages/**/*.ts', { query: '?raw', import: 'default', eager: true }))) {
  const code = /= describe(?:Reading)?\(\{\n  code: '(\w+)'/u.exec(text)?.[1];
  if (code) SOURCES[code] = (SOURCES[code] ?? '') + text;
}
const codes = [...LANGUAGES.map(({ code }) => code), ...NOT_OFFERED];

describe('the descriptions of the languages', () => {
  it('has one for every language the app offers', () => {
    expect(LANGUAGES.filter(({ code }) => descriptionOf(code)?.code !== code || readingDescriptionOf(code)?.code !== code)).toEqual([]);
  });

  it('is in the two lists of languages when it has files', () => {
    expect(LANGUAGES.map(({ code }) => code).sort()).toEqual(Object.keys(SOURCES).sort());
  });

  it('is asked every question: a language relies on a shared answer only where that is written down', () => {
    const relying = Object.entries({ ...MOST_LANGUAGES, ...MOST_LANGUAGES_READING }).flatMap(([area, answers]) =>
      Object.keys(answers).map((question) => {
        const own = (code: string) => new RegExp(`^    ${question}: `, 'mu').test(SOURCES[code]!);
        return [`${area}.${question}`, Object.keys(SOURCES).filter((code) => !own(code)).sort().join(' ')];
      }),
    );
    expect(Object.fromEntries(relying)).toEqual(RELY_ON_THE_SHARED_ANSWER);
  });

  it('is found by any tag of the language', () => {
    expect(descriptionOf('pt-BR')?.code).toBe('pt');
    expect(descriptionOf('zh_Hant')?.code).toBe('zh');
    expect(descriptionOf('xx')).toBeUndefined();
  });

  it('says which languages are written without spaces, from right to left, and with a capital on every noun', () => {
    expect(codes.filter(writtenWithoutSpaces).sort()).toEqual(['ja', 'km', 'lo', 'my', 'th', 'zh']);
    expect(codes.filter(isRightToLeft).sort()).toEqual(['ar', 'ckb', 'dv', 'fa', 'he', 'ps', 'ur', 'yi']);
    expect(codes.filter(capitalisesNouns).sort()).toEqual(['de', 'lb']);
  });
});
