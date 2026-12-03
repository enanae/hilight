/**
 * "Back to my place" (story D2): a jump from Contents keeps the place the reader left, and the slip offers the way
 * back. A second jump keeps the first place. The place is let go once the reader reads on for a page where they
 * landed, goes back, or opens another book. The desktop Contents column (story W4) reads `keptPlace` too.
 */
import { effect, signal } from '@preact/signals';
import type { ReadingPlace } from '../reader/reader';
import type { BookLocation } from '../types';
import { reader } from './actions';
import { onePage } from './contents';
import { actionToast, type ActionToast } from './state';

export interface KeptPlace {
  place: ReadingPlace;
  /** The Contents entry the reader was in ("La casa del río"), or null when the book's contents name none there. */
  label: string | null;
  /** How far into that entry, from 0 to 1. */
  done: number;
}

/** The place kept by the last jump from Contents, until it is let go. */
export const keptPlace = signal<KeptPlace | null>(null);

/** Where the kept place is (Reader.progress), to tell a jump that went nowhere. */
let keptAt: number | null = null;
/** Where the reader landed after the last jump (Reader.progress), to tell when they have read on for a page. */
let landedAt: number | null = null;
/** The slip offered for the kept place, so that only that one is taken away. */
let offered: ActionToast | null = null;

/** Go to an entry of the contents, keeping the place left (unless one is kept already), and offer the way back. */
export async function jumpTo(location: BookLocation, to: string | null, from: Omit<KeptPlace, 'place'>): Promise<void> {
  if (!keptPlace.value) {
    keptPlace.value = { place: reader.position(), ...from };
    keptAt = reader.progress.value;
  }
  landedAt = null;
  await reader.goTo(location);
  landedAt = reader.progress.value;
  // Landed within a page of the kept place (the start of the chapter the reader is at the start of): nothing to go back to.
  if (landedAt !== null && keptAt !== null && Math.abs(landedAt - keptAt) < onePage(reader.sectionLengths.value)) return letGo();
  offer(to, keptPlace.value);
}

/** Back to the kept place, and let it go. */
export async function goBack(): Promise<void> {
  const kept = keptPlace.value;
  if (!kept) return;
  letGo();
  await reader.returnTo(kept.place);
}

/** "Now in El puente." / "You were 62% into La casa del río." with "Back to my place". */
export function slipText(to: string | null, kept: KeptPlace): { message: string; detail: string } {
  const percent = `${Math.round(kept.done * 100)}%`;
  return {
    message: to ? `Now in ${to}.` : 'Now at another chapter.',
    detail: kept.label ? `You were ${percent} into ${kept.label}.` : `You were ${percent} into the chapter you left.`,
  };
}

function offer(to: string | null, kept: KeptPlace): void {
  offered = { ...slipText(to, kept), label: 'Back to my place', run: () => void goBack(), lasting: true };
  actionToast.value = offered;
}

function letGo(): void {
  keptPlace.value = null;
  keptAt = null;
  landedAt = null;
  if (actionToast.peek() === offered) actionToast.value = null;
  offered = null;
}

// Read on for a page from where the jump landed, or another book: the place is let go.
effect(() => {
  const progress = reader.progress.value;
  const lengths = reader.sectionLengths.value;
  if (landedAt !== null && progress !== null && progress - landedAt >= onePage(lengths)) letGo();
});
effect(() => {
  void reader.book.value;
  if (keptPlace.peek()) letGo();
});
