/**
 * A word wearing the soft ink fill that the word in focus wears in the book, for a word outside the book: Settings'
 * traced sentence and its pictures. The size comes from the book's own fill (outline.ts) and the ink from the same
 * tokens. `fading` is the fill a word leaves behind as the reader moves on.
 */
import type { ComponentChildren, JSX } from 'preact';
import { WORD_FILL } from '../../phrases/outline';

export function FocusFill({ fading = false, children }: { fading?: boolean; children: ComponentChildren }): JSX.Element {
  return (
    <span class={fading ? 'focus-fill focus-fill-fading' : 'focus-fill'} style={{ '--fill-pad': `${WORD_FILL.pad}px`, '--fill-radius': `${WORD_FILL.radius}px` }}>
      {children}
    </span>
  );
}
