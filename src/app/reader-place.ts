/**
 * Where the reader's place in the open book is, and how much of the story is read up to it: the one answer for the
 * cover behind the book, Home, Contents and the place saved (docs/one-place.md).
 *
 * After a jump the place is still the one they left (kept-place.ts), until they have read on for a page where they
 * landed: a reader who had only gone to the last story met "75%" on the cover and 0% in Contents (simulated readers,
 * 27 Dec 2026). The bottom bar is meant to differ: it counts the page on screen (storyProgress in story-range.ts).
 */
import { computed } from '@preact/signals';
import { textProgress } from '../reader/text-lengths';
import { reader } from './book-reader';
import { keptPlace } from './kept-place';
import { openStory, storyShare } from './story-range';

/** How far through the book's whole text the reader's place is (0..1); null while the text is not measured. */
export const placeProgress = computed<number | null>(() => {
  const kept = keptPlace.value;
  if (!kept) return reader.progress?.value ?? null;
  if (kept.progress != null) return kept.progress;
  // Left before the text was measured: counted from the place itself.
  const lengths = reader.sectionLengths?.value ?? null;
  return lengths && textProgress(lengths, kept.place.sectionIndex, kept.place.scrollFraction);
});

/** How much of the open book's story is read, up to the reader's place (0..1); null while the text is not measured. */
export const readShare = computed<number | null>(() => {
  const progress = placeProgress.value;
  const lengths = reader.sectionLengths?.value ?? null;
  const story = openStory.value;
  return progress === null || !lengths || !story ? null : storyShare(progress, lengths, story);
});
