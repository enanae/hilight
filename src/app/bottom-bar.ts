/**
 * What the bottom bar says about how far the reader is (story RK2): a setting with a default, as readers differ.
 * Chosen in Settings, Page; "64% known" shows beside it only when the reader turns it on (story PG1).
 */
import { keptSetting, onceChosen, oneOf } from '../kept-setting';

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
export const bottomBarShows = keptSetting(BOTTOM_BAR_KEY, onceChosen(oneOf(BOTTOM_BAR_CHOICES, 'pages-left')));

/**
 * Whether the bottom bar shows how much of the book's text is known while reading (story PG1): hidden by default, so
 * that the page says how much of the chapter is left and nothing about the reader. The chapter end and Vocabulary
 * still show it. Readers who used the app before get the new default too.
 */
export const BOTTOM_BAR_KNOWN_KEY = 'hilight-bottom-bar-known';
export const BOTTOM_BAR_KNOWN_CHOICES = ['hide', 'show'] as const;
export type BottomBarKnown = (typeof BOTTOM_BAR_KNOWN_CHOICES)[number];

export const isBottomBarKnown = (value: unknown): value is BottomBarKnown => BOTTOM_BAR_KNOWN_CHOICES.includes(value as BottomBarKnown);

export const bottomBarKnown = keptSetting(BOTTOM_BAR_KNOWN_KEY, onceChosen(oneOf(BOTTOM_BAR_KNOWN_CHOICES, 'hide')));
