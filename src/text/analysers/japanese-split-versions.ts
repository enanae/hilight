/**
 * The names under which each Japanese pack's splits of a book are kept on the device (kept-splits.ts). Each pack keeps
 * the other's beside its own, for the words marked with it (japanese-both-readings.ts).
 */
import { IPADIC_SPLITS_VERSION, SUDACHI_SPLITS_VERSION } from '../../stored-versions';
import list from './sudachi-files.json';

export const IPADIC_SPLITS = `ipadic-${IPADIC_SPLITS_VERSION}`;
export const SUDACHI_SPLITS = `sudachi-${list.version}-${SUDACHI_SPLITS_VERSION}`;
