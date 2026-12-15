import { readStored, storageProblemReported, writeStored } from '../storage';
import { changesSinceBackup } from './backup-reminder';
import { currentPlace } from './home-screen';
import { dataKeptByBrowser } from './backup-risk';
import { ask, isWaiting, type RequestAnswerAt } from './requests';

/**
 * Ask the browser to keep this site's data (saved words, the open book)
 * when the device runs short of space. Browsers that grant it no longer
 * clear the data by themselves; where the request is unknown or refused,
 * nothing changes. Asked once per start; an answer already given is kept
 * by the browser.
 */
export async function keepStoredData(): Promise<boolean> {
  const kept = await askToKeep();
  dataKeptByBrowser.value = kept;
  return kept;
}

async function askToKeep(): Promise<boolean> {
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
/**
 * The note's value once the reader answered it or put it away. Builds before 9 Dec wrote 'shown', on the 3 Dec build
 * as soon as the note appeared, even when "Reload to update" took its place at once and the reader never saw it
 * through (R22 ruth-3): 'shown' is not read, so the note is asked once more.
 */
export const KEEP_DATA_NOTE_SAID = 'answered';

/** Placeholder text, for the writer: in a Safari tab on an iPhone or iPad, which deletes a site's data after seven days without a visit. */
export const NOT_KEPT_IN_SAFARI = 'Back up now and then, or Safari may delete your words when you don’t open HiLight for seven days.';
/** Placeholder text, for the writer: any other browser that did not promise to keep the data. */
export const NOT_KEPT = 'Back up now and then, or this browser may delete your words.';
/** Placeholder text, for the writer: HiLight opened from the Home Screen, where "this browser" is not what the reader sees (R17, Jonas). */
export const NOT_KEPT_ON_HOME_SCREEN = 'Back up now and then, or your device may delete your words.';

/**
 * When the browser did not promise to keep the data (`kept` false) and there
 * are words that are in no backup yet, say so once per device, with a Back up
 * button: at the next chapter end (story MA6). Waits for a later start after a
 * storage problem. It counts as said once the reader answers or puts it away.
 */
export function tellIfDataNotKept(kept: boolean, backUp: (at?: RequestAnswerAt) => void): void {
  if (kept || readStored(KEEP_DATA_NOTE_KEY) === KEEP_DATA_NOTE_SAID || changesSinceBackup() === 0) return;
  // One storage message at a time: after a problem this page load, this waits for a later start (story M7).
  if (isWaiting('storage') || storageProblemReported()) return;
  const said = () => void writeStored(KEEP_DATA_NOTE_KEY, KEEP_DATA_NOTE_SAID);
  ask({
    id: 'storage',
    message: notKeptMessage(),
    label: 'Back up now',
    run: (at) => {
      said();
      backUp(at);
    },
    dismissed: said,
    atRisk: true,
  });
}

/** What the note says, by where HiLight is open. */
function notKeptMessage(): string {
  const place = currentPlace();
  if (place === 'ios-browser') return NOT_KEPT_IN_SAFARI;
  if (place === 'ios-home-screen' || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches)) return NOT_KEPT_ON_HOME_SCREEN;
  return NOT_KEPT;
}
