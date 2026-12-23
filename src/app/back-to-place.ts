/**
 * "Back to my place" (story D2): a jump from Contents keeps the place the reader left, and the slip offers the way
 * back. A second jump keeps the first place. The place is let go once the reader reads on for a page where they
 * landed, goes back, or opens another book. The desktop Contents column (story W4) reads `keptPlace` too.
 */
import { percentText } from '../percent';
import { effect, signal } from '@preact/signals';
import { keptPlace, type KeptPlace } from './kept-place';
import type { BookLocation, TocItem } from '../types';
import { reader } from './book-reader';
import { onePage, pathTo } from './contents';
import { actionToast, type ActionToast } from './state';
import { WIDER_THAN_PHONE } from '../screen-size';

export { keptPlace, type KeptPlace } from './kept-place';

/**
 * The Contents entry the reader went to last, or went back to: several entries can share one section (one file of the
 * epub), and only this tells them apart. Contents marks it as where the reader is while its section is shown.
 */
export const chosenEntry = signal<{ toc: readonly TocItem[]; path: number[] } | null>(null);

/** Where the kept place is (Reader.progress), to tell a jump that went nowhere. */
let keptAt: number | null = null;
/** Where the reader landed after the last jump (Reader.progress), to tell when they have read on for a page. */
let landedAt: number | null = null;
/** The slip offered for the kept place, so that only that one is taken away. */
let offered: ActionToast | null = null;

/** From this width Contents is a column beside the page and stays open after a jump (story W4, Ane's pick 3B). */
const BESIDE_PAGE = WIDER_THAN_PHONE;

/** Whether Contents stays open after a jump, with Back to my place at its top instead of the slip: wider than a phone. */
export function contentsStaysOpen(): boolean {
  return window.matchMedia?.(BESIDE_PAGE).matches === true;
}

/**
 * Go to an entry of the contents, keeping the place left (unless one is kept already), and offer the way back: by
 * the slip on a phone; wider, Contents stays open with Back to my place at its top (W4), so no slip.
 */
export async function jumpTo(location: BookLocation, to: string | null, from: Omit<KeptPlace, 'place' | 'progress'>): Promise<void> {
  if (!keptPlace.value) {
    keptAt = reader.progress.value;
    keptPlace.value = { place: reader.position(), progress: keptAt, ...from };
  } else if (keptPlace.value.onlyLooking) {
    // Chosen in Contents after a look: now the reader means to read there.
    keptPlace.value = { ...keptPlace.value, onlyLooking: false };
  }
  landedAt = null;
  await reader.goTo(location);
  landedAt = reader.progress.value;
  // Landed within a page of the kept place (the start of the chapter the reader is at the start of): nothing to go back to.
  if (landedAt !== null && keptAt !== null && Math.abs(landedAt - keptAt) < onePage(reader.sectionLengths.value)) return letGo();
  if (!contentsStaysOpen()) offer(to, keptPlace.value);
}

/**
 * Go somewhere else in the book from outside Contents (Open in book on a word's page in Vocabulary, R19), keeping the
 * place left as a jump from Contents does, and offer the way back with the slip.
 */
export async function goKeepingPlace(go: () => Promise<void>, to: string | null): Promise<void> {
  if (!keptPlace.value) {
    const toc = reader.book.peek()?.toc ?? [];
    const path = pathTo(toc, reader.sectionIndex.peek(), chosenEntry.peek()?.path ?? null);
    keptAt = reader.progress.value;
    keptPlace.value = { place: reader.position(), progress: keptAt, path, label: path ? (entryLabel(toc, path) ?? null) : null, done: null, onlyLooking: true };
  }
  landedAt = null;
  await go();
  landedAt = reader.progress.value;
  if (landedAt !== null && keptAt !== null && Math.abs(landedAt - keptAt) < onePage(reader.sectionLengths.value)) return letGo();
  offer(to, keptPlace.value!);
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

/** "II, 62%": the kept place as the column's Back to my place names it (W4). */
export function placeName(kept: KeptPlace): string {
  return [kept.label, kept.done === null ? null : percentText(kept.done)].filter(Boolean).join(', ');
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

/** The place named for the book's first page, which the slip says "on" (a chapter is "in"). */
export const FIRST_PAGE = 'the first page';

/** "Now in El puente." / "Now on the first page." / "You were 62% into La casa del río." with "Back to my place". */
export function slipText(to: string | null, kept: KeptPlace): { message: string; detail: string } {
  const message = to === FIRST_PAGE ? `Now on ${to}.` : to ? `Now in ${to}.` : 'Now at another chapter.';
  if (kept.done === null) return { message, detail: kept.label ? `You were in ${kept.label}.` : 'You were in the chapter you left.' };
  const percent = percentText(kept.done);
  return { message, detail: kept.label ? `You were ${percent} into ${kept.label}.` : `You were ${percent} into the chapter you left.` };
}

function offer(to: string | null, kept: KeptPlace): void {
  // The way back is part of the jump the reader just asked for, so it is there as soon as the page is (R21 graham-7).
  offered = { ...slipText(to, kept), label: 'Back to my place', run: () => void goBack(), answers: true };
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
  chosenEntry.value = null;
  if (keptPlace.peek()) letGo();
});
