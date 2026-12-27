/** A phone with a full-size book: every place scrolled with a finger, and the book where it was (lib/full-reader-walk.mjs). */
import { PHONE } from './lib/full-reader.mjs';
import { placesKeepTheBookWhereItWas, scrollsWell, wordPageScrolls } from './lib/full-reader-walk.mjs';

export const knownDefects = {};
/**
 * Each test restores 4,000 words and walks long lists: longer than the usual 90 s.
 * Vocabulary takes longer still: a finger goes 60 screens down it and back up in over 300 swipes, 3 to 3.5 minutes on a
 * fast computer and over 4 on GitHub's.
 */
const LONG_TEST_MS = 240_000;
export const timeouts = {
  phoneVocabularyScrolls: 600_000,
  phonePracticeScrolls: LONG_TEST_MS,
  phoneHistoryScrolls: LONG_TEST_MS,
  phoneContentsScrolls: LONG_TEST_MS,
  phoneSettingsScrolls: LONG_TEST_MS,
  phoneHelpScrolls: LONG_TEST_MS,
  phoneSortScrolls: LONG_TEST_MS,
  phoneTextScrolls: LONG_TEST_MS,
  phoneWordPageScrolls: LONG_TEST_MS,
  phonePlacesKeepTheBookWhereItWas: LONG_TEST_MS,
};

export async function phoneVocabularyScrolls(ctx) {
  await scrollsWell(ctx, PHONE, 'Vocabulary');
}

export async function phonePracticeScrolls(ctx) {
  await scrollsWell(ctx, PHONE, 'Practice');
}

export async function phoneHistoryScrolls(ctx) {
  await scrollsWell(ctx, PHONE, 'Reading log');
}

export async function phoneContentsScrolls(ctx) {
  await scrollsWell(ctx, PHONE, 'Contents');
}

export async function phoneSettingsScrolls(ctx) {
  await scrollsWell(ctx, PHONE, 'Settings');
}

export async function phoneHelpScrolls(ctx) {
  await scrollsWell(ctx, PHONE, 'Help');
}

export async function phoneSortScrolls(ctx) {
  await scrollsWell(ctx, PHONE, 'Sort words');
}

export async function phoneTextScrolls(ctx) {
  await scrollsWell(ctx, PHONE, 'Text');
}

export async function phoneWordPageScrolls(ctx) {
  await wordPageScrolls(ctx, PHONE);
}

export async function phonePlacesKeepTheBookWhereItWas(ctx) {
  await placesKeepTheBookWhereItWas(ctx, PHONE);
}
