/** What the page's place (page-place.ts) needs to know from the reader, and where a section can be arrived at. */
import type { FarText } from './far-text';
import type { SectionView } from './section-view';

/**
 * Where to scroll once a section is shown. `keep`: the chapter button just pressed back where it
 * was on screen (`line`, see linePosition), so that it can be pressed again without moving.
 */
export type Arrival = 'top' | 'bottom' | { fragment: string } | { fraction: number; textOffset?: number; lineShift?: number } | { keep: HTMLElement; line: number };

/** What the page place needs from the reader around it. */
export interface PlaceHost {
  /** The section shown now, or null. */
  shown(): { scroller: HTMLElement; view: SectionView; endOffer: { row: HTMLElement } | null } | null;
  /** Where the shown section was to be arrived at, while it is not on the page. */
  arrival(): Arrival | null;
  vertical(): boolean;
  busy(): boolean;
  /** The words away from the screen are still being marked: a line above it can still wrap otherwise, and move the text on screen. */
  marking(): boolean;
  /** The shown section's marked word spans, in order. */
  markedSpans(): HTMLElement[];
  /** The shown section's word spans as they are now (section-word-index.ts). */
  shownSpans(): HTMLElement[];
  /** The characters of the section's text before a word. */
  offsetOf(word: HTMLElement): number | undefined;
  /** The shown long section's far paragraphs, while followed (far-text.ts). */
  farText(): FarText | null;
}
