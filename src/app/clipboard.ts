/** What the reader copied, for the Paste buttons. */

/** Whether this browser lets a page read the clipboard: a Paste button is offered only then. */
export const canPaste = (): boolean => typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

/** The text the reader copied; empty when there is none, or when the reader or the browser refused. */
export async function copiedText(): Promise<string> {
  try {
    return (await navigator.clipboard.readText()).trim();
  } catch {
    // The reader can still paste into the box the usual way.
    return '';
  }
}
