/**
 * Where a word's sentences are in the book: a soft rounded line from start to
 * end, the part already read shaded, one dot per sentence and a small
 * triangle under "you are here". The shown sentence's dot is a ring on the
 * line. A tap or click on the line shows the sentence of the nearest dot. The
 * line is cut into stretches, and a stretch's dots are stacked, at most three,
 * on the line, above it and below it, so that a word met often reads as heaps where it is met most. The line is hidden from screen readers: the arrows
 * beside it and the "3 of 19" line say the same.
 */
import type { JSX } from 'preact';

/** The line is cut into this many stretches; the dots of one stretch are stacked rather than drawn over each other. */
const STRETCHES = 28;
/** Stacks are at most this many dots high: a stretch with more sentences shows this many. */
const MAX_STACK = 3;
/** Where each dot of a stack sits from the line, in px: on it, above it, below it (as in the locked mockup). */
const LANES = [0, -8, 8];
/** Within this share of the line's ends, "you are here" runs inward from its triangle instead of round it. */
const LABEL_ROOM = 0.18;
/** Within this share of the line's ends, "you are here" stands in for "start" or "end": centred on a phone's track,
 * it reaches about this far, and the two would print over each other ("staryou are here"). */
const END_WORD_ROOM = 0.32;

interface Props {
  /** Each sentence's place in the book, 0..1, in reading order. */
  places: readonly number[];
  /** The shown sentence, an index into places. */
  current: number;
  /** Where the reader is, 0..1; null when unknown (no book open). */
  readTo: number | null;
  onPick: (index: number) => void;
}

export function BookTrack({ places, current, readTo, onPick }: Props): JSX.Element {
  const rows = stackRows(places);
  const pick = (event: MouseEvent) => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (box.width === 0) return;
    const at = (event.clientX - box.left) / box.width;
    onPick(nearest(places, at));
  };
  return (
    <div class="vb-track" aria-hidden="true">
      <div class="vb-track-line" onClick={pick}>
        <span class="vb-track-read" style={{ width: `${(readTo ?? 0) * 100}%` }} />
        {places.map((place, i) =>
          rows[i] === null ? null : <span key={i} class="vb-track-dot" style={{ left: `${stretchCentre(place) * 100}%`, top: `calc(50% + ${LANES[rows[i]!] ?? 0}px)` }} />,
        )}
        {places[current] !== undefined && <span class="vb-track-dot current" style={{ left: `${places[current]! * 100}%` }} />}
      </div>
      <div class="vb-track-axis">
        <span>{readTo === null || readTo > END_WORD_ROOM ? 'start' : ''}</span>
        {readTo !== null && (
          <span class="vb-track-here" data-edge={readTo < LABEL_ROOM ? 'start' : readTo > 1 - LABEL_ROOM ? 'end' : undefined} style={{ left: `${readTo * 100}%` }}>
            you are here
          </span>
        )}
        <span>{readTo === null || readTo < 1 - END_WORD_ROOM ? 'end' : ''}</span>
      </div>
    </div>
  );
}

/** The index of the place nearest `at`. */
export function nearest(places: readonly number[], at: number): number {
  let best = 0;
  places.forEach((place, i) => {
    if (Math.abs(place - at) < Math.abs((places[best] ?? 0) - at)) best = i;
  });
  return best;
}

/** The stretch of the line a place falls in. */
function stretchOf(place: number): number {
  return Math.min(Math.floor(place * STRETCHES), STRETCHES - 1);
}

/** The middle of the place's stretch, where its stack stands. */
function stretchCentre(place: number): number {
  return (stretchOf(place) + 0.5) / STRETCHES;
}

/** For each dot, how many dots sit under it in its stretch's stack (0 on the line); null for a dot over MAX_STACK, not drawn. */
export function stackRows(places: readonly number[]): (number | null)[] {
  const heights = new Map<number, number>();
  return places.map((place) => {
    const stretch = stretchOf(place);
    const height = heights.get(stretch) ?? 0;
    heights.set(stretch, height + 1);
    return height < MAX_STACK ? height : null;
  });
}
