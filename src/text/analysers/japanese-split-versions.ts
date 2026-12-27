/**
 * The names under which each Japanese pack's splits of a book are kept on the device (kept-splits.ts). Each pack keeps
 * the other's beside its own, for the words marked with it (japanese-both-readings.ts).
 */
import list from './sudachi-files.json';

/** Raise when the words japanese.ts makes change, so that splits kept on the device from before are not used. */
const IPADIC_WORDS_VERSION = 2;
/** Raise when what sudachi.worker.ts gives for a text changes (its analyse, or withDrawnDashes), so that books are split afresh. */
const SUDACHI_PIECES_VERSION = 1;

export const IPADIC_SPLITS = `ipadic-${IPADIC_WORDS_VERSION}`;
export const SUDACHI_SPLITS = `sudachi-${list.version}-${SUDACHI_PIECES_VERSION}`;
