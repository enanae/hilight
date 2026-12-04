import { readStored, storageProblemReported, writeStored } from '../storage';
import { changesSinceBackup } from './backup-reminder';
import { currentPlace } from './home-screen';
import { actionToast } from './state';

/**
 * Ask the browser to keep this site's data (saved words, the open book)
 * when the device runs short of space. Browsers that grant it no longer
 * clear the data by themselves; where the request is unknown or refused,
 * nothing changes. Asked once per start; an answer already given is kept
 * by the browser.
 */
export async function keepStoredData(): Promise<boolean> {
  try {
    const storage = navigator.storage;
    if (typeof storage?.persist !== 'function') return false;
    if (typeof storage.persisted === 'function' && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}

/** Kept once the reader has been told that this browser may clear their words: it is said once per device. */
export const KEEP_DATA_NOTE_KEY = 'hilight-keep-data-note';

/** Placeholder text, for the writer: in a Safari tab on an iPhone or iPad, which deletes a site's data after seven days without a visit. */
export const NOT_KEPT_IN_SAFARI = 'Safari may delete your words if you don’t open HiLight for seven days. Back up now and then, or add HiLight to your Home Screen.';
/** Placeholder text, for the writer: any other browser that did not promise to keep the data. */
export const NOT_KEPT = 'This browser may delete your words when the device runs short of space. Back up now and then to keep them safe.';

/**
 * When the browser did not promise to keep the data (`kept` false) and there
 * are words that are in no backup yet, say so once, with a Back up button.
 * Waits for a later start while another message with a button is on screen, or after a storage problem.
 */
export function tellIfDataNotKept(kept: boolean, backUp: () => void): void {
  if (kept || readStored(KEEP_DATA_NOTE_KEY) === 'shown' || changesSinceBackup() === 0) return;
  // One storage message at a time: after a problem this page load, this waits for a later start (story M7).
  if (actionToast.value !== null || storageProblemReported()) return;
  writeStored(KEEP_DATA_NOTE_KEY, 'shown');
  actionToast.value = {
    message: currentPlace() === 'ios-browser' ? NOT_KEPT_IN_SAFARI : NOT_KEPT,
    label: 'Back up',
    run: backUp,
  };
}
