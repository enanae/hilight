import { useEffect } from 'preact/hooks';
import { deviceSaysOffline, onNetworkChange } from '../../../dictionary/network';
import { dismissToast, showNotice, toasts } from '../../state';

const STILL_WORKS = 'You can still read, mark words, see definitions you already looked up, and practise saved words.';
/** Said once per offline period, as a notice. */
export const OFFLINE_MESSAGE = `You are offline. ${STILL_WORKS}`;
/**
 * The same when the device says it has a connection: the dictionary may be the only thing out of reach, and a reader
 * whose other pages open does not believe "You are offline".
 */
export const DICTIONARY_UNREACHABLE = `HiLight could not reach the dictionary, and will try again the next time you look up a word. ${STILL_WORKS}`;

/**
 * One notice when the dictionary cannot be reached, saying what still works;
 * not again until the connection has come back, and taken away when it does.
 * Each failed lookup still says so in its own popup.
 */
export function useOfflineNotice(): void {
  useEffect(() => {
    let said = false;
    return onNetworkChange((online) => {
      if (!online) {
        if (!said) showNotice(deviceSaysOffline() ? OFFLINE_MESSAGE : DICTIONARY_UNREACHABLE);
        said = true;
        return;
      }
      said = false;
      for (const toast of toasts.value) if (toast.message === OFFLINE_MESSAGE || toast.message === DICTIONARY_UNREACHABLE) dismissToast(toast);
    });
  }, []);
}
