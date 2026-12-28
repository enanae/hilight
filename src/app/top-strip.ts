/**
 * Whether the reading screen shows how much of the book the reader knows: the bar of levels over "62% known", beside ⋯
 * in the bottom bar (Ane, 14 Dec and 27 Dec 2026). It was a thin strip at the top of the page once, hence the names
 * here. On until the reader turns it off in Settings, Page.
 */
import { keptSetting, onceChosen, oneOf } from '../kept-setting';

export const TOP_STRIP_KEY = 'hilight-top-strip';
export const TOP_STRIP_CHOICES = ['show', 'hide'] as const;
export type TopStrip = (typeof TOP_STRIP_CHOICES)[number];

export const isTopStrip = (value: unknown): value is TopStrip => TOP_STRIP_CHOICES.includes(value as TopStrip);

export const topStrip = keptSetting(TOP_STRIP_KEY, onceChosen(oneOf(TOP_STRIP_CHOICES, 'show')));

/**
 * The share of the book known from which it is shown while reading. A low figure
 * discouraged readers: all nine simulated readers shown 4% or 10%, and both who saw 25% first. From 40% on it pleased
 * them, and most asked for it from there (27 Dec 2026). The end of a chapter
 * and the shelf show it from the first word.
 */
export const SHOWN_FROM_KNOWN = 0.4;

export const knownEnoughToShow = (known: number): boolean => known >= SHOWN_FROM_KNOWN;
