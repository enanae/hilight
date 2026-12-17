/**
 * Words printed in a Taiwan variant spelling that the dictionary files under another one (閒逛, filed as 閑逛), as
 * the page met them. Since 17 Dec 2026 such a word is saved as printed (chinese-words.ts, sameWordSimplified);
 * before, a Traditional-script reader's level was saved under the dictionary's spelling. src/app/variant-spellings.ts
 * moves such a level to the printed spelling once the page shows it, so that the reader sees their level again.
 */

/** Printed spelling → the dictionary's spelling, for every such word met since the app started. */
const met = new Map<string, string>();
const listeners = new Set<() => void>();

/** Note that the page showed `printed`, which the dictionary spells `filed`. Cheap when already noted. */
export function noteVariantMet(printed: string, filed: string): void {
  if (met.get(printed) === filed) return;
  met.set(printed, filed);
  for (const listener of listeners) listener();
}

/** The variant spellings met so far: printed → the dictionary's spelling. */
export function variantsMet(): ReadonlyMap<string, string> {
  return met;
}

/** Call `listener` whenever a variant spelling is met for the first time. Returns the unsubscribe. */
export function onVariantMet(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
