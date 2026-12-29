/**
 * Draws its children over the page and outside the element they are written in, so that a panel that is cut at its edges, or
 * is moving, neither cuts them nor takes them along.
 *
 * Drawn with its own render, as FrameSlot.tsx is: preact/compat's createPortal would add its module to the main chunk.
 */
import { render, type ComponentChildren } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';

export function OverPage({ children }: { children: ComponentChildren }): null {
  const [place] = useState(() => document.createElement('div'));
  useLayoutEffect(() => {
    document.body.append(place);
    return () => {
      render(null, place);
      place.remove();
    };
  }, [place]);
  useLayoutEffect(() => render(<>{children}</>, place));
  return null;
}
