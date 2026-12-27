/**
 * The reader's own word panel: whether this site offers one, and the arrangement for the open book's language.
 *
 * For now only the dev site has it (Ane, 27 Dec 2026: "we'll iterate more when i've gotten to test it out in the dev
 * browser for a bit"), and a build opened on the computer that made it, where the tests run. On the published site the
 * word panel is HiLight's own whatever is stored. Ane decides when readers get it: `offered` is the one place to change.
 */
import { arrangementIn, definitionPlace, readArrangements, type PanelArrangement, type StoredArrangements } from '../word-panel/arrangement';
import { keptSetting } from '../kept-setting';
import { definitionShown } from './word-sheet';

export const WORD_PANEL_KEY = 'hilight-word-panel';

const ON_THIS_COMPUTER: readonly string[] = ['localhost', '127.0.0.1'];

const offered = (): boolean => __DEV_COMMIT__ !== '' || ON_THIS_COMPUTER.includes(location.hostname);

const arrangements = keptSetting<StoredArrangements>(WORD_PANEL_KEY, {
  read: (stored) => readArrangements(parsed(stored)),
  write: (value) => (value.all || value.only ? JSON.stringify(value) : null),
});

function parsed(stored: string | null): unknown {
  try {
    return JSON.parse(stored ?? 'null') as unknown;
  } catch {
    return null;
  }
}

/** The reader's own arrangement for books in this language; null where the word panel is HiLight's own. */
export function ownArrangement(language: string): PanelArrangement | null {
  return offered() ? arrangementIn(arrangements.value, language) : null;
}

/** Whether the definition waits until the reader asks for it: said by the reader's own panel, or else in Settings. */
export function definitionWaits(language: string): boolean {
  const own = ownArrangement(language);
  return own ? definitionPlace(own) === 'asked' : definitionShown.value === 'tap';
}
