/**
 * Holding the reader's place while the page settles (see the reader's holdPlace): `keep` puts the place back after
 * each late change of layout, until the reader scrolls, taps or presses a key, the page is scrolled far away by
 * something else, or the time is up and the page has settled.
 */

/** How often a page that was still settling when the time was up is asked again. */
const ASK_AGAIN_MS = 250;
/** A scroll this short is rounding. */
const ROUNDING_PX = 1;

interface Hold {
  /** The scroller's offset along the scroll axis. */
  offset(): number;
  /** Half the screen along the scroll axis: a scroll farther than this from where the hold left the page lets go. */
  halfScreen(): number;
  /** How long the page is along the scroll axis (its scroll height in horizontal text). */
  length(): number;
  /** How long to hold, at least while nothing lets go. */
  ms: number;
  /** Whether the text can still change size once `ms` have passed: held until it no longer can. */
  settling?(): boolean;
  /** The page was at rest where the reader left it: any scroll from there lets go, however short. */
  atRest?: boolean;
  /** Told once, when the hold lets go, whatever the reason. */
  onReleased(): void;
}

/** Hold while `watched` change size and the fonts arrive. Returns a function that lets go. */
export function holdWhileSettling(scroller: HTMLElement, watched: readonly Element[], keep: () => void, { offset, halfScreen, length, ms, settling, atRest = false, onReleased }: Hold): () => void {
  let holding = true;
  // Where the hold left the page. A scroll far from it (more than half a screen) was made by something else: a jump
  // to a link, the next part, a word revealed. That is the new place: holding the old one would take the page back
  // there as paragraphs laid out late (content-visibility) change the text's height.
  //
  // A scroll no farther than the page grew or shrank since then is the browser's own scroll anchoring, keeping something
  // on screen as the text changed size: the place is put back, as the ResizeObserver would have. When something
  // measured the page between two frames, the scroll came in before the ResizeObserver did, and a place at the end of
  // a chapter was let go 132 px short of it (23 Dec 2026).
  let left = offset();
  let long = length();
  // A page just opened may be nudged as it settles. Later a short scroll is a place of its own (Next word brought into
  // view), and putting the old one back would hide the word again.
  let onlyFarScrollsLetGo = !atRest;
  const keepHere = () => {
    keep();
    left = offset();
    long = length();
  };
  const onScroll = () => {
    const moved = Math.abs(offset() - left);
    if (moved <= (onlyFarScrollsLetGo ? halfScreen() : ROUNDING_PX)) return;
    if (moved <= Math.abs(length() - long) + ROUNDING_PX) keepHere();
    else release();
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(keepHere);
  for (const element of watched) resized?.observe(element);
  void document.fonts?.ready.then(() => {
    if (holding) keepHere();
  });
  const inputs = ['pointerdown', 'wheel', 'keydown', 'touchstart'] as const;
  let timer = setTimeout(timeIsUp, ms);
  function timeIsUp(): void {
    if (!settling?.()) return release();
    onlyFarScrollsLetGo = false;
    timer = setTimeout(timeIsUp, ASK_AGAIN_MS);
  }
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
