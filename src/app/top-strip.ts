/**
 * Whether the top of the reading screen shows the whole book's words in their levels (Ane, 14 Dec): a thin strip
 * above the book's name, so that marking a common word shows its level's part of the book grow. On until the reader
 * turns it off in Settings, Page: it has no numbers in it, and seeing a mark move the whole book is what it is for.
 */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

export const TOP_STRIP_KEY = 'hilight-top-strip';
export const TOP_STRIP_CHOICES = ['show', 'hide'] as const;
export type TopStrip = (typeof TOP_STRIP_CHOICES)[number];

export const isTopStrip = (value: unknown): value is TopStrip => TOP_STRIP_CHOICES.includes(value as TopStrip);

const stored = readStored(TOP_STRIP_KEY);
export const topStrip = signal<TopStrip>(isTopStrip(stored) ? stored : 'show');
effect(() => {
  const value = topStrip.value;
  if (value !== 'show' || readStored(TOP_STRIP_KEY) !== null) writeStored(TOP_STRIP_KEY, value);
});
