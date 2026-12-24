/**
 * How a long section comes into the layout: its first screens first and the held blocks put back a slice a frame,
 * its far paragraphs laid out as they come near the screen and then the rest a slice a frame, and once all are laid
 * out, the paragraphs far from the screen left out (far-text.ts). Moved out of createReader as it was (23 Dec 2026).
 */
import { whenIdle } from '../browser-turns';
import { followFarText, type FarText } from './far-text';
import { hasUnlaid, layOutAhead, layOutSome } from './late-layout';
import type { SectionView } from './section-view';

/** Characters of text put back into the layout each frame after the first screens of a long section are drawn (in browsers without content-visibility). */
export const PUT_BACK_CHARS = 15_000;
/** Characters of text of a long section's far paragraphs laid out each frame once its words are marked (late-layout.ts). */
const LAY_OUT_CHARS = 8_000;
/** Characters of vertical text brought back into the layout at a time after a change of its size, and the pause before the first: another press may follow. */
const BRING_BACK_CHARS = 2_500;
const BRING_BACK_AFTER_MS = 600;

/** Whether a long section may leave its far paragraphs unlaid (content-visibility, book-words.css; see late-layout.ts). */
export function laysOutLate(): boolean {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('content-visibility', 'auto');
}

/** What the long section layout needs from the reader around it. */
export interface LongLayoutHost {
  /** The page of the section shown, while there is one. */
  shown(): { scroller: HTMLElement; view: SectionView } | null;
  /** Bumped by every navigation, so that work for a section no longer shown stops. */
  navigation(): number;
  vertical(): boolean;
  /** Resolves at the next frame. */
  frame(): Promise<unknown>;
  /** Lays out the paragraphs above the screen keeping the text still; false when there were none (page-place.ts). */
  layOutPassed(): boolean;
  /** Every paragraph is laid out: what counts pages works them out again. */
  allLaidOut(): void;
  /** Vertical text left out for a change of its size came back into the layout: some of it, or the last of it. */
  broughtBack(all: boolean): void;
}

export type LongLayout = ReturnType<typeof createLongLayout>;

export function createLongLayout(host: LongLayoutHost) {
  /** Stops laying out a long section's paragraphs as they come near the screen (late-layout.ts layOutAhead). */
  let stopLayingOutAhead = (): void => {};
  /** The shown long section's paragraphs left out of the layout while far from the screen, once all are laid out (far-text.ts). */
  let farText: FarText | null = null;
  /** Done when every block of the shown section is in the layout (see putBackHeld). */
  let puttingBack: Promise<void> = Promise.resolve();

  /** Lay out the rest of a long section's far paragraphs a slice a frame, so none is drawn late on a fast scroll (late-layout.ts). */
  async function layOutRest(token: number): Promise<void> {
    let more = true;
    while (more) {
      await host.frame();
      const mounted = host.shown();
      if (token !== host.navigation() || !mounted || mounted.view.content.dataset.hlLong === undefined) return;
      more = layOutSome(mounted.view.content, mounted.scroller, host.vertical(), LAY_OUT_CHARS);
      // layOutSome stops at a paragraph above the screen: those are laid out keeping the text still, and then the rest.
      // Far text is measured only once every paragraph has its real height (22 Dec 2026: 653 were left at guessed ones).
      if (!more && hasUnlaid(mounted.view.content)) more = host.layOutPassed();
    }
    host.allLaidOut();
    const mounted = host.shown();
    if (!mounted) return;
    const far = (farText = followFarText(mounted.view.content, mounted.scroller, host.vertical()));
    void whenIdle().then(() => token === host.navigation() && far === farText && far.start());
  }

  /** Bumped at each change of the text's size: the bringing back of the change before ends. */
  let sizeChanges = 0;

  /** Bring vertical text left out for a change of its size back into the layout, a few paragraphs each idle moment. */
  async function bringBackVertical(far: FarText): Promise<void> {
    const change = ++sizeChanges;
    await new Promise((resolve) => setTimeout(resolve, BRING_BACK_AFTER_MS));
    const current = () => change === sizeChanges && far === farText;
    let more = true;
    while (more) {
      await whenIdle();
      if (!current()) return;
      more = far.bringBackSome(BRING_BACK_CHARS);
      host.broughtBack(!more);
    }
  }

  /** Put the held blocks back into the layout a slice a frame, once the first screens are drawn. */
  async function putBackHeld(token: number): Promise<void> {
    let more = true;
    while (more) {
      await host.frame();
      const mounted = host.shown();
      if (token !== host.navigation() || !mounted) return;
      // Where far paragraphs are laid out late (laysOutLate), the rest costs little to lay out: all of it at once.
      more = mounted.view.putBack(laysOutLate() ? Infinity : PUT_BACK_CHARS);
    }
  }

  return {
    /** Stop the layout of the section shown before: laying out ahead, and leaving far paragraphs out. */
    stop(): void {
      stopLayingOutAhead();
      farText?.stop();
      farText = null;
    },
    /** The section is on the page: put back its held blocks when it `holds` some, and lay out ahead when it is long. */
    shown(holds: boolean): void {
      const mounted = host.shown();
      puttingBack = holds ? putBackHeld(host.navigation()) : Promise.resolve();
      if (mounted && mounted.view.content.dataset.hlLong !== undefined) stopLayingOutAhead = layOutAhead(mounted.view.content, mounted.scroller, () => host.vertical());
    },
    /** Stop laying out the section's paragraphs as they come near the screen. */
    stopAhead: () => stopLayingOutAhead(),
    layOutRest,
    /** Done when every block of the shown section is in the layout. */
    puttingBack: () => puttingBack,
    farText: () => farText,
    /** The text is about to change size: only what is around the screen changes with it at once. Whether any was left out. */
    leaveOutForSize(): boolean {
      const left = farText?.narrow() ?? false;
      if (left && farText && host.vertical()) void bringBackVertical(farText);
      return left;
    },
  };
}
