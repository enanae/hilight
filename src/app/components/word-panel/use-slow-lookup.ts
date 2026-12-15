import { useEffect, useState } from 'preact/hooks';
import type { LookupResult } from '../../../types';
import type { DefinitionPopup as DefinitionPopupState } from '../../state';

/** After this long without an answer the panel's live region says the dictionary is slow. */
export const SLOW_MS = 5000;

/** Whether the word's lookup has run past SLOW_MS with no answer. */
export function useSlowLookup(popup: DefinitionPopupState | null, result: LookupResult | null): boolean {
  /** The popup whose lookup has run past SLOW_MS. */
  const [slowFor, setSlowFor] = useState<DefinitionPopupState | null>(null);
  useEffect(() => {
    if (!popup || result) return;
    const timer = setTimeout(() => setSlowFor(popup), SLOW_MS);
    return () => clearTimeout(timer);
  }, [popup, result !== null]);
  return popup !== null && result === null && slowFor === popup;
}
