import { useEffect, useRef, useState } from 'preact/hooks';
import type { LookupResult } from '../../../types';
import { retryDefinition } from '../../actions';
import type { DefinitionPopup as DefinitionPopupState } from '../../state';

/** After this long without an answer the popup says the dictionary is slow, and offers to keep waiting or stop. */
export const SLOW_MS = 5000;

/**
 * Whether the word's lookup has run past SLOW_MS with no answer, and Keep waiting: after it the slow message is not
 * shown again for that word, and a lookup that ends in "taking too long" (fetch-json.ts's own limit) is retried once.
 */
export function useSlowLookup(popup: DefinitionPopupState | null, result: LookupResult | null): { slow: boolean; keepWaiting: () => void } {
  /** The popup whose lookup has run past SLOW_MS. */
  const [slowFor, setSlowFor] = useState<DefinitionPopupState | null>(null);
  /** The word for which the reader chose Keep waiting, and whether its one automatic retry has been used. */
  const kept = useRef<{ anchor: DOMRect; retried: boolean } | null>(null);
  useEffect(() => {
    if (!popup || result) return;
    const timer = setTimeout(() => setSlowFor(popup), SLOW_MS);
    return () => clearTimeout(timer);
  }, [popup, result !== null]);
  useEffect(() => {
    const keep = kept.current;
    if (!popup || !keep || keep.anchor !== popup.anchor || keep.retried) return;
    if (result && !result.ok && result.reason === 'timeout') {
      keep.retried = true;
      retryDefinition();
    }
  }, [result]);
  const slow = popup !== null && result === null && slowFor === popup && kept.current?.anchor !== popup.anchor;
  const keepWaiting = () => {
    if (!popup) return;
    kept.current = { anchor: popup.anchor, retried: false };
    setSlowFor(null);
  };
  return { slow, keepWaiting };
}
