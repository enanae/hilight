/**
 * While the page moves under a finger's pan and glides on after it. A finger that comes down while it still glides after
 * a flick stops it, and opens nothing. A scroll the app makes (no pan before it, or after a pause) is not a glide.
 */

/** A page that scrolled this recently is still gliding after a flick: a finger that comes down then only stops it. */
const GLIDE_MS = 100;

export interface PageGlide {
  /** Whether the page is still gliding after a finger's pan; asking ends the glide. */
  stop(): boolean;
  /** Take the listeners away. */
  forget(): void;
}

export function watchPageGlide(content: HTMLElement): PageGlide {
  /** When the page last moved under or after a finger's pan, else null. */
  let glidedAt: number | null = null;
  const onPan = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') glidedAt = performance.now();
  };
  const onScroll = (): void => {
    if (glidedAt === null) return;
    const now = performance.now();
    glidedAt = now - glidedAt < GLIDE_MS ? now : null;
  };

  // Scroll events do not bubble; a capturing listener on the document hears the scroller's.
  const page = content.ownerDocument;
  page.addEventListener('scroll', onScroll, { capture: true, passive: true });
  // The browser takes a finger that pans the page (pointercancel).
  content.addEventListener('pointercancel', onPan);

  return {
    stop() {
      const gliding = glidedAt !== null && performance.now() - glidedAt < GLIDE_MS;
      glidedAt = null;
      return gliding;
    },
    forget() {
      page.removeEventListener('scroll', onScroll, { capture: true });
      content.removeEventListener('pointercancel', onPan);
    },
  };
}
