/**
 * A place's own control drawn in its frame: at the title row's end (Sort's Undo; Modal `slots`) or, on a phone, before
 * Close in the last row (Sort's Ignore; Vocabulary's Words | Phrases, Choose words, Find a word, Back up now: Ane,
 * 29 Dec), so the frame keeps one title row and one bottom band (GR3). On a computer, whose places have no last row
 * beside a book, the control is drawn where the component stands, as `inPlace` when it has another look there.
 *
 * Drawn into the slot with its own render (not preact/compat's createPortal, which would add its module to the main
 * chunk, as lazy.tsx notes): the controls take no context, only props and signals.
 */
import { render, type ComponentChildren, type JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { wideScreen } from './frame-place';

interface Props {
  name: 'head-end' | 'last-start';
  children: ComponentChildren;
  inPlace?: ComponentChildren;
}

export function FrameSlot({ name, children, inPlace = children }: Props): JSX.Element {
  const marker = useRef<HTMLSpanElement>(null);
  const [slot, setSlot] = useState<Element | null>(null);
  useLayoutEffect(() => {
    if (name === 'last-start' && wideScreen()) return;
    setSlot(marker.current?.closest('.frame')?.querySelector(`.frame-slot[data-slot="${name}"]`) ?? null);
  }, [name]);
  useLayoutEffect(() => {
    if (slot) render(<>{children}</>, slot);
  });
  useLayoutEffect(() => (slot ? () => render(null, slot) : undefined), [slot]);
  return (
    <span ref={marker} class="frame-slot-marker">
      {slot ? null : inPlace}
    </span>
  );
}
