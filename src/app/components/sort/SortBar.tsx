/**
 * Where a word is met, drawn as the book's own progress bar (R21 C, the pick): the bar from the book's start to its
 * end with the part read shaded and a bookmark at the reader's place, and a tick for each stretch of the book the word
 * is met in, taller where it is met more. Always one row. The shown sentence's place is ringed in the word's colour, as
 * the word is marked in the sentence. A finger along the bar (or a pointer over it) moves the ring, and the card's
 * sentence follows it to that place in the book: the reader learns that a tick is a place by trying it.
 *
 * Hidden from screen readers: the sentence under it says the same, and the ticks are a picture of where.
 */
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { BAR_STRETCHES, stretchOf, type SortItem } from '../../../pile/pile';
import { vocabulary } from '../../../vocab/vocabulary';

/** A tick is this many px high for one place, and grows this much for each more, up to the most. */
const TICK_BASE_PX = 8;
const TICK_STEP_PX = 1.5;
const TICK_MOST_PX = 18;

/** The sample a finger or pointer has chosen on the bar of the card on top, by the word it is for. */
export const pickedPlace = signal<{ word: string; index: number } | null>(null);

/** The sample of the item the bar points at now, or null for the card's own sentence. */
function pickedSample(item: SortItem): { at: number; sentence: string } | null {
  const picked = pickedPlace.value;
  return picked && picked.word === item.word ? (item.samples?.[picked.index] ?? null) : null;
}

/** The sentence the card shows: the one at the place picked on the bar, else its own. */
export function shownSentence(item: SortItem): string | null {
  return pickedSample(item)?.sentence ?? item.sentence;
}

/** How many places fall in each stretch of the bar. */
export function stretchCounts(places: readonly number[]): number[] {
  const counts = new Array<number>(BAR_STRETCHES).fill(0);
  for (const place of places) counts[stretchOf(place)]! += 1;
  return counts;
}

/** A tick's height in px for so many places. */
export function tickHeight(count: number): number {
  return Math.min(TICK_MOST_PX, TICK_BASE_PX + count * TICK_STEP_PX);
}

/** The middle of a stretch, 0..1, where its tick stands. */
const centre = (place: number) => (stretchOf(place) + 0.5) / BAR_STRETCHES;

/** The sample nearest a point on the bar, 0..1: the one whose tick is nearest. */
export function nearestSample(samples: readonly { at: number }[], x: number): number {
  let best = 0;
  samples.forEach((sample, i) => {
    if (Math.abs(centre(sample.at) - x) < Math.abs(centre(samples[best]!.at) - x)) best = i;
  });
  return best;
}

export function SortBar({ item, lang, live = false }: { item: SortItem; lang: string; live?: boolean }): JSX.Element {
  const counts = stretchCounts(item.places);
  const shownAt = pickedSample(item)?.at ?? item.at;
  const kept = useRef<number | null>(null);
  const dragging = useRef<number | null>(null);
  const samples = live ? (item.samples ?? []) : [];
  // The card's own sentence again when this card goes (answered, or another card on top).
  useEffect(() => () => void (live && pickedPlace.peek()?.word === item.word && (pickedPlace.value = null)), [item.word, live]);

  const at = (event: PointerEvent) => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return box.width > 0 ? Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) : null;
  };
  const show = (event: PointerEvent) => {
    const x = at(event);
    if (x === null || samples.length === 0) return;
    const index = nearestSample(samples, x);
    if (pickedPlace.peek()?.index !== index || pickedPlace.peek()?.word !== item.word) pickedPlace.value = { word: item.word, index };
  };
  const current = () => (pickedPlace.peek()?.word === item.word ? pickedPlace.peek()!.index : null);
  const handlers =
    samples.length > 0
      ? {
          onPointerDown: (event: PointerEvent) => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            dragging.current = event.pointerId;
            (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
            event.stopPropagation();
            show(event);
          },
          onPointerMove: (event: PointerEvent) => {
            // A finger drags; a mouse shows the place under it without a press, as pointing along the bar.
            if (dragging.current === event.pointerId || (event.pointerType === 'mouse' && dragging.current === null)) show(event);
          },
          onPointerUp: (event: PointerEvent) => {
            if (dragging.current !== event.pointerId) return;
            dragging.current = null;
            // Let go: the place stays, also for a mouse once clicked.
            kept.current = current();
          },
          onPointerCancel: () => void (dragging.current = null),
          onPointerEnter: (event: PointerEvent) => {
            if (event.pointerType === 'mouse') kept.current = current();
          },
          onPointerLeave: (event: PointerEvent) => {
            // Pointed along and left without a click: the sentence that was there before comes back.
            if (event.pointerType !== 'mouse' || dragging.current !== null) return;
            pickedPlace.value = kept.current === null ? null : { word: item.word, index: kept.current };
          },
        }
      : {};
  const readTo = item.readTo;
  return (
    <div class={`sort-bar${samples.length > 0 ? ' follows' : ''}`} aria-hidden="true" {...handlers}>
      <span class="sort-bar-track">{readTo !== null && <span class="sort-bar-read" style={{ width: `${readTo * 100}%` }} />}</span>
      {counts.map((count, i) =>
        count === 0 ? null : <span key={i} class="sort-bar-tick" style={{ left: `${((i + 0.5) / BAR_STRETCHES) * 100}%`, height: `${tickHeight(count)}px` }} />,
      )}
      {shownAt !== undefined && <span class="sort-bar-ring" data-level={vocabulary.level(lang, item.word)} style={{ left: `${centre(shownAt) * 100}%` }} />}
      {readTo !== null && <span class="sort-bar-bookmark" style={{ left: `${readTo * 100}%` }} />}
    </div>
  );
}
