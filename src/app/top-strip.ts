/**
 * Whether the reading screen shows the whole book's words in their levels (Ane, 14 Dec): a thin strip, at the top of
 * the page until 27 Dec 2026 (hence the names here), now beside ⋯ in the bottom bar, so that marking a common word shows its level's part of the book grow. On until the reader
 * turns it off in Settings, Page: it has no numbers in it, and seeing a mark move the whole book is what it is for.
 */
import { keptSetting, onceChosen, oneOf } from '../kept-setting';

export const TOP_STRIP_KEY = 'hilight-top-strip';
export const TOP_STRIP_CHOICES = ['show', 'hide'] as const;
export type TopStrip = (typeof TOP_STRIP_CHOICES)[number];

export const isTopStrip = (value: unknown): value is TopStrip => TOP_STRIP_CHOICES.includes(value as TopStrip);

export const topStrip = keptSetting(TOP_STRIP_KEY, onceChosen(oneOf(TOP_STRIP_CHOICES, 'show')));
