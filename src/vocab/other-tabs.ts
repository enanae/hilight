/**
 * The app's tabs on one device tell each other which words they stored (a BroadcastChannel), so that a word marked in
 * one tab shows its level in the others without a reload.
 */

/** What a tab tells the others after storing rows or deleting them: the words. */
export interface StoredElsewhere {
  language: string;
  words: string[];
}

function isStoredElsewhere(data: unknown): data is StoredElsewhere {
  if (typeof data !== 'object' || data === null) return false;
  const told = data as Record<string, unknown>;
  return typeof told.language === 'string' && Array.isArray(told.words) && told.words.every((word) => typeof word === 'string');
}

export interface OtherTabs {
  /** Tell the other tabs the words just stored. */
  tell(language: string, words: string[]): void;
}

/** `name`: the channel's; without one nothing is told or heard. `onStored` hears of the words another tab stored. */
export function openOtherTabs(name: string | undefined, onStored: (told: StoredElsewhere) => void): OtherTabs {
  const channel = name && typeof BroadcastChannel === 'function' ? new BroadcastChannel(name) : null;
  channel?.addEventListener('message', (event) => {
    if (isStoredElsewhere(event.data)) onStored(event.data);
  });
  return {
    tell(language, words) {
      if (words.length > 0) channel?.postMessage({ language, words } satisfies StoredElsewhere);
    },
  };
}
