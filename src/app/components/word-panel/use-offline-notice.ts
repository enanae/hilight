import { useEffect } from 'preact/hooks';
import { onNetworkChange } from '../../../dictionary/network';
import { dismissToast, showNotice, toasts } from '../../state';

/** Said once per offline period, as a notice. */
export const OFFLINE_MESSAGE =
  'You are offline. You can still read, mark words, see definitions you already looked up, and practise saved words.';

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
        if (!said) showNotice(OFFLINE_MESSAGE);
        said = true;
        return;
      }
      said = false;
      for (const toast of toasts.value) if (toast.message === OFFLINE_MESSAGE) dismissToast(toast);
    });
  }, []);
}
