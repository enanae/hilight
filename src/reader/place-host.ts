/** What the page's place (page-place.ts) needs to know from the reader, and where a section can be arrived at. */
import type { FarText } from './far-text';
import type { OpenSection } from './open-section';
import type { SectionWordIndex } from './section-word-index';

/**
 * Where to scroll once a section is shown. `keep`: the chapter button just pressed back where it
 * was on screen (`line`, see linePosition), so that it can be pressed again without moving.
 */
export type Arrival = 'top' | 'bottom' | { fragment: string } | { fraction: number; textOffset?: number; lineShift?: number } | { keep: HTMLElement; line: number };

/** What the page place needs from the reader around it. */
export interface PlaceHost {
  open: OpenSection;
  index: Pick<SectionWordIndex, 'shownSpans' | 'offsetOf'>;
  /** The shown long section's far paragraphs, while followed (far-text.ts). */
  farText(): FarText | null;
}
