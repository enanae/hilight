import { readStored, storageProblemReported, writeStored } from '../storage';
import { changesSinceBackup } from './backup-tally';
import { BEFORE_A_LONG_BREAK, dataKeptByBrowser, deletesAfterSevenDays, riskClues, whyBackUp, whyBeforeALongBreak, type RiskClues } from './backup-risk';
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

/** Kept once the reader has been told why to back up in a browser that did not promise to keep the data: once per device. */
export const KEEP_DATA_NOTE_KEY = 'hilight-keep-data-note';
/**
 * The note's value once the reader answered it or put it away. Builds before 9 Dec wrote 'shown', on the 3 Dec build
 * as soon as the note appeared, even when "Reload to update" took its place at once and the reader never saw it
 * through (R22 ruth-3): 'shown' is not read, so the note is asked once more.
 */
export const KEEP_DATA_NOTE_SAID = 'answered';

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
  const clues = riskClues();
  const said = () => void writeStored(KEEP_DATA_NOTE_KEY, KEEP_DATA_NOTE_SAID);
  ask({
    id: 'storage',
    message: notKeptMessage(clues),
    label: 'Back up now',
    run: (at) => {
      said();
      backUp(at);
    },
    dismissed: said,
    // Only the seven days are soon enough to be said before a chapter ends.
    atRisk: deletesAfterSevenDays(clues),
  });
}

/** What the note says: what to do about the seven days where they are counted, and what a backup does elsewhere. */
export function notKeptMessage(clues: RiskClues): string {
  return deletesAfterSevenDays(clues) ? `${BEFORE_A_LONG_BREAK} ${whyBeforeALongBreak(clues)}` : `Some of your words or phrases are not in a backup yet. ${whyBackUp(clues)}`;
}
