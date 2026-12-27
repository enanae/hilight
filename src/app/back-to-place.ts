/**
 * "Back to my place" (story D2): a jump from Contents keeps the place the reader left, and the slip offers the way
 * back. A second jump keeps the first place. The place is let go once the reader reads on for a page where they
 * landed, goes back, or opens another book. Contents reads `keptPlace` too, and has the way back at its top.
 */
import { percentOf, percentText } from '../percent';
import { effect, signal } from '@preact/signals';
import { keptPlace, type KeptPlace } from './kept-place';
import type { BookLocation, TocItem } from '../types';
import { reader } from './book-reader';
import { onePage, pathTo } from './contents';
import { storyProgress } from './story-range';
import { actionToast, type ActionToast } from './state';
import { wideScreen } from './components/frame/frame-place';

export { keptPlace, type KeptPlace } from './kept-place';

/**
 * The Contents entry the reader went to last, or went back to: several entries can share one section (one file of the
 * epub), and only this tells them apart. Contents marks it as where the reader is while its section is shown.
 */
export const chosenEntry = signal<{ toc: readonly TocItem[]; path: number[] } | null>(null);

/**
 * Where the reader landed after the last jump (Reader.progress), to tell when they have read on for a page; further
 * back when they went back from there (Previous chapter): they read on from that page.
 */
let landedAt: number | null = null;
/** Jumps on their way: until they land, the reader's progress is still that of the page before. */
let jumping = 0;
/** The slip offered for the kept place, so that only that one is taken away. */
let offered: ActionToast | null = null;

/**
 * Whether Contents stays open after a jump, with Back to my place at its top instead of the slip: where it is a column
 * beside the page (story W4, Ane's pick 3B), and not where it covers the page, as on a phone held on its side.
 */
export function contentsStaysOpen(): boolean {
  return wideScreen();
}

/**
 * Go to an entry of the contents, keeping the place left (unless one is kept already), and offer the way back: by
 * the slip on a phone; wider, Contents stays open with Back to my place at its top (W4), so no slip.
 */
export async function jumpTo(location: BookLocation, from: Omit<KeptPlace, 'place' | 'progress'>): Promise<void> {
  if (!keptPlace.value) {
    keptPlace.value = { place: reader.position(), progress: reader.progress.value, ...from };
  } else if (keptPlace.value.onlyLooking) {
    // Chosen in Contents after a look: now the reader means to read there.
    keptPlace.value = { ...keptPlace.value, onlyLooking: false };
  }
  await land(() => reader.goTo(location));
  if (keptPlace.value && !contentsStaysOpen()) offer(keptPlace.value);
}

/** Make the jump. The kept place is let go when the reader landed within a page of it: there is nothing to go back to. */
async function land(go: () => Promise<unknown>): Promise<void> {
  jumping++;
  try {
    await go();
  } finally {
    jumping--;
    landedAt = reader.progress.value;
  }
  const left = keptPlace.value?.progress ?? null;
  if (landedAt !== null && left !== null && Math.abs(landedAt - left) < onePage(reader.sectionLengths.value)) letGo();
}

/**
 * Go somewhere else in the book from outside Contents (Open in book on a word's page in Vocabulary, R19), keeping the
 * place left as a jump from Contents does, and offer the way back with the slip.
 */
export async function goKeepingPlace(go: () => Promise<void>): Promise<void> {
  if (!keptPlace.value) {
    const toc = reader.book.peek()?.toc ?? [];
    const path = pathTo(toc, reader.sectionIndex.peek(), chosenEntry.peek()?.path ?? null);
    keptPlace.value = { place: reader.position(), progress: reader.progress.value, path, label: path ? (entryLabel(toc, path) ?? null) : null, done: null, onlyLooking: true };
  }
  await land(go);
  if (keptPlace.value) offer(keptPlace.value);
}

function entryLabel(items: readonly TocItem[], path: readonly number[]): string | undefined {
  let item: TocItem | undefined;
  let level: readonly TocItem[] = items;
  for (const i of path) {
    item = level[i];
    if (!item) return undefined;
    level = item.children;
  }
  return item?.label.trim();
}

/** How far into its chapter the kept place is, as a percentage; null at its start, or when that is not known. */
function percentInto(kept: KeptPlace): string | null {
  return kept.done === null || percentOf(kept.done) === 0 ? null : percentText(kept.done);
}

/** "II, 62%": the kept place as Back to my place in Contents names it (W4). */
export function placeName(kept: KeptPlace): string {
  return [kept.label, percentInto(kept)].filter(Boolean).join(', ');
}

/** Back to the kept place, and let it go. */
export async function goBack(): Promise<void> {
  const kept = keptPlace.value;
  if (!kept) return;
  letGo();
  const toc = reader.book.peek()?.toc;
  chosenEntry.value = toc && kept.path ? { toc, path: kept.path } : null;
  await reader.returnTo(kept.place);
}

/**
 * "You were 62% into La casa del río." beside "Back to my place": the place the button goes to. The chapter on screen is
 * not named: the reader may go on to another one, and the page and the bottom bar say which it is.
 */
export function slipText(kept: KeptPlace): string {
  const chapter = kept.label ?? 'the chapter you left';
  const percent = percentInto(kept);
  if (percent) return `You were ${percent} into ${chapter}.`;
  return kept.done === null ? `You were in ${chapter}.` : `You were at the start of ${chapter}.`;
}

function offer(kept: KeptPlace): void {
  // The way back is part of the jump the reader just asked for, so it is there as soon as the page is (R21 graham-7).
  offered = { message: slipText(kept), label: 'Back to my place', run: () => void goBack(), answers: true };
  actionToast.value = offered;
}

function letGo(): void {
  keptPlace.value = null;
  landedAt = null;
  if (actionToast.peek() === offered) actionToast.value = null;
  offered = null;
}

// Read on for a page from where the jump landed, or another book: the place is let go.
effect(() => {
  const progress = reader.progress.value;
  const lengths = reader.sectionLengths.value;
  if (!keptPlace.value || jumping > 0 || progress === null) return;
  // Not known yet: the text was not measured when they landed, or the book was opened again after a jump.
  if (landedAt === null || progress < landedAt) landedAt = progress;
  // A last story shorter than a page is read on to the end of the book.
  else if (progress - landedAt >= onePage(lengths) || (progress > landedAt && (storyProgress.value ?? 0) >= 1)) letGo();
});
// Another book than when this file was loaded, or than the one before: a place stored with the open book stays.
let bookNow = reader.book.peek();
effect(() => {
  const book = reader.book.value;
  if (book === bookNow) return;
  bookNow = book;
  chosenEntry.value = null;
  if (keptPlace.peek()) letGo();
});
