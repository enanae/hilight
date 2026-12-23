/**
 * The box above the first paragraph on screen, in the book's text but not of it (Reader.showLead): the page is moved so
 * that the box is at the top, and the paragraph under it comes back to the top when the box goes. Moved out of
 * createReader as it was (23 Dec 2026).
 */
import { blockOf } from '../text/blocks';
import { partEndBox, type SectionView } from './section-view';

/**
 * Where a title page block stands on screen as it is taken away. Measured before the block is emptied: empty, it has
 * no height and never counted as in view, so the hold on the place taken when the block was shown went on and put the
 * first paragraph back where it had been, a screen below the top, with the text before it on screen (a press with no
 * pointer, as a screen reader or a test makes; 17 Dec). The caller lets that hold go first: the block's room goes, and
 * the page's offset already puts what was under it where the block began. Only a block scrolled partly away
 * (`scrolledInto`) brings the paragraph to the top by a scroll.
 */
function leadInView(host: HTMLElement, scroller: HTMLElement | null, vertical: boolean): { inView: boolean; scrolledInto: boolean } {
  if (scroller === null || !host.isConnected) return { inView: false, scrolledInto: false };
  const box = host.getBoundingClientRect();
  const screen = scroller.getBoundingClientRect();
  const inView = box.bottom > screen.top;
  const scrolledInto = inView && (vertical ? box.right > screen.right + 1 : box.top < screen.top - 1);
  return { inView, scrolledInto };
}

/** What the lead row needs from the reader around it. */
export interface LeadRowHost {
  /** The page of the section shown, while there is one. */
  shown(): { scroller: HTMLElement; host: HTMLElement; view: SectionView } | null;
  firstVisibleWord(): HTMLElement | null;
  vertical(): boolean;
  /** Stop keeping a restored place. */
  release(): void;
  scrollToStartOf(element: Element): void;
  /** Keep the first word on screen where it is while the page settles. */
  holdPlace(): void;
  /** The page changed size: what counts pages works them out again. */
  changed(): void;
}

export type LeadRow = ReturnType<typeof createLeadRow>;

export function createLeadRow(host: LeadRowHost) {
  /** The box above the first paragraph (show), while it is there. */
  let lead: { box: HTMLElement; remove: () => void } | null = null;

  function clear(): void {
    lead?.remove();
  }

  function show(draw: (box: HTMLElement | null) => void): (() => void) | null {
    const mounted = host.shown();
    clear();
    const word = mounted ? host.firstVisibleWord() : null;
    if (!mounted || !word) return null;
    const { content } = mounted.view;
    const { host: box, body } = partEndBox(content.ownerDocument);
    box.classList.add('hl-lead-row');
    if (mounted.host.dataset.writing) box.dataset.writing = mounted.host.dataset.writing;
    blockOf(word, content).before(box);
    draw(body);
    const remove = () => {
      if (lead?.box !== box) return;
      lead = null;
      // Taken away while in view (Start reading), the paragraph under it comes to the top, where the block began.
      const under = box.nextElementSibling;
      const { inView, scrolledInto } = leadInView(box, host.shown()?.scroller ?? null, host.vertical());
      if (inView) host.release();
      draw(null);
      box.remove();
      if (inView && under) {
        if (scrolledInto) host.scrollToStartOf(under);
        host.holdPlace();
      }
      host.changed();
    };
    lead = { box, remove };
    host.release();
    host.scrollToStartOf(box);
    host.holdPlace();
    return remove;
  }

  return {
    show,
    clear,
    /** The box shown, or null. */
    shown: () => lead?.box ?? null,
  };
}
