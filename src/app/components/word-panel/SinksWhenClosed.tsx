import { useLayoutEffect } from 'preact/hooks';
import { WORD_PANEL, leaveAfterRemoval, stopLeaving } from '../../../leaving';

/** The name the word panel's leaving copy is kept under (motion.ts). */
const LEAVING_PANEL = WORD_PANEL;

/**
 * The phone's word panel, closed by any way but a drag (which already sends it off, settleSheet), sinks away down
 * the screen as the Menu's places do, so the reader sees it go rather than wonder whether it was there (motion
 * round 2, study 1B). Rendered inside the panel: its clean-up runs only as the panel goes, while it is still in the page.
 */
export function SinksWhenClosed({ element }: { element: { current: HTMLDivElement | null } }) {
  useLayoutEffect(() => {
    // Opened again while the last one is still sinking: only this one shows.
    stopLeaving(LEAVING_PANEL);
    const sheet = element.current;
    return () => {
      // Only the phone's sheet: the laptop's card goes at once, as it comes (style guide 2.13).
      if (sheet?.isConnected && sheet.classList.contains('hl-popup-sheet')) leaveAfterRemoval(sheet, 'down', LEAVING_PANEL);
    };
  }, []);
  return null;
}
