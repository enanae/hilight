/**
 * Saves that wait a moment after the reader's last change (a note as it is typed, the use record's counts, the
 * diary's last sign of reading) must still happen when the page goes away inside that moment: a reload, a closed
 * tab, or a phone putting the app away and later killing it. Phones hide a page more reliably than they fire
 * pagehide, so both are listened to.
 */

/** Run `save` whenever the page is hidden or left. Returns a function that stops. */
export function saveWhenLeaving(save: () => void): () => void {
  const whenHidden = () => {
    if (document.visibilityState === 'hidden') save();
  };
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', whenHidden);
  return () => {
    window.removeEventListener('pagehide', save);
    document.removeEventListener('visibilitychange', whenHidden);
  };
}

export interface DelayedSave {
  /** Save `ms` after the last call, or as soon as the page is hidden or left, whichever comes first. */
  soon(): void;
  /** Save now, if a save is waiting. */
  now(): void;
  /** Forget the waiting save. */
  cancel(): void;
}

/**
 * Leaving, for a save into IndexedDB: Chrome drops a write begun as late as pagehide on a reload or a closed tab, so
 * beforeunload starts it. Listened to only while a save waits, as a beforeunload listener keeps some browsers from
 * holding the page for a quick Back.
 */
function listenWhileWaiting(save: () => void): () => void {
  const stopLeaving = saveWhenLeaving(save);
  window.addEventListener('beforeunload', save);
  return () => {
    stopLeaving();
    window.removeEventListener('beforeunload', save);
  };
}

/** A save that waits for the changes to stop, and never waits past the page going away. */
export function delayedSave(save: () => void, ms: number): DelayedSave {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopListening: (() => void) | null = null;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    stopListening?.();
    stopListening = null;
  };
  const now = () => {
    const waiting = timer !== undefined;
    cancel();
    if (waiting) save();
  };
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(now, ms);
    stopListening ??= listenWhileWaiting(now);
  };
  return { soon, now, cancel };
}
