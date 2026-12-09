/**
 * Holding the reader's place while the page settles (see the reader's holdPlace): `keep` puts the place back after
 * each late change of layout, until the reader scrolls, taps or presses a key, the page is scrolled far away by
 * something else, or the time is up.
 */

interface Hold {
  /** The scroller's offset along the scroll axis. */
  offset(): number;
  /** Half the screen along the scroll axis: a scroll farther than this from where the hold left the page lets go. */
  halfScreen(): number;
  /** How long to hold, at most. */
  ms: number;
  /** Told once, when the hold lets go, whatever the reason. */
  onReleased(): void;
}

/** Hold while `watched` change size and the fonts arrive. Returns a function that lets go. */
export function holdWhileSettling(scroller: HTMLElement, watched: readonly Element[], keep: () => void, { offset, halfScreen, ms, onReleased }: Hold): () => void {
  let holding = true;
  // Where the hold left the page. A scroll far from it (more than half a screen) was made by something else: a jump
  // to a link, the next part, a word revealed. That is the new place: holding the old one would take the page back
  // there as paragraphs laid out late (content-visibility) change the text's height.
  let left = offset();
  const keepHere = () => {
    keep();
    left = offset();
  };
  const onScroll = () => {
    if (Math.abs(offset() - left) > halfScreen()) release();
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(keepHere);
  for (const element of watched) resized?.observe(element);
  void document.fonts?.ready.then(() => {
    if (holding) keepHere();
  });
  const inputs = ['pointerdown', 'wheel', 'keydown', 'touchstart'] as const;
  const timer = setTimeout(() => release(), ms);
  function release(): void {
    if (!holding) return;
    holding = false;
    clearTimeout(timer);
    resized?.disconnect();
    scroller.removeEventListener('scroll', onScroll);
    for (const type of inputs) scroller.removeEventListener(type, release, true);
    onReleased();
  }
  for (const type of inputs) scroller.addEventListener(type, release, { capture: true, passive: true });
  return release;
}
