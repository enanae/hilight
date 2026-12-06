/**
 * What the bottom bar says about how far the reader is (story RK2): a setting with a default, as readers differ.
 * Chosen in Settings, Page; "64% known" stays beside it in every choice.
 */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

export const BOTTOM_BAR_KEY = 'hilight-bottom-bar';

export const BOTTOM_BAR_CHOICES = ['pages-left', 'book', 'chapter-of', 'none'] as const;
export type BottomBarShows = (typeof BOTTOM_BAR_CHOICES)[number];

/** The choices as Settings names them. */
export const BOTTOM_BAR_NAMES: Record<BottomBarShows, string> = {
  'pages-left': 'Pages left in the chapter',
  book: 'How far you are in the book',
  'chapter-of': 'Chapter 3 of 12',
  none: 'No number',
};

export const isBottomBarShows = (value: unknown): value is BottomBarShows => BOTTOM_BAR_CHOICES.includes(value as BottomBarShows);

/** Pages left in the chapter until the reader chooses: what most readers use while reading. */
const stored = readStored(BOTTOM_BAR_KEY);
export const bottomBarShows = signal<BottomBarShows>(isBottomBarShows(stored) ? stored : 'pages-left');
effect(() => {
  const value = bottomBarShows.value;
  if (value !== 'pages-left' || readStored(BOTTOM_BAR_KEY) !== null) writeStored(BOTTOM_BAR_KEY, value);
});
