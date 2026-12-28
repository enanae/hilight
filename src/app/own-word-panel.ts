/**
 * The reader's own word panel: whether this site offers one, and the arrangement for the open book's language.
 *
 * For now only the dev site has it (Ane, 27 Dec 2026: "we'll iterate more when i've gotten to test it out in the dev
 * browser for a bit"), and a build opened on the computer that made it, where the tests run. On the published site the
 * word panel is HiLight's own whatever is stored. Ane decides when readers get it: `offered` is the one place to change.
 */
import { signal } from '@preact/signals';
import { arrangementIn, definitionPlace, readArrangements, scopeIn, withPanel, type PanelArrangement, type PanelScope, type StoredArrangements } from '../word-panel/arrangement';
import { keptSetting, onceChosen } from '../kept-setting';
import { readStored } from '../storage';
import { definitionShown } from './word-sheet';

export const WORD_PANEL_KEY = 'hilight-word-panel';

const ON_THIS_COMPUTER: readonly string[] = ['localhost', '127.0.0.1'];

const offered = (): boolean => __DEV_COMMIT__ !== '' || ON_THIS_COMPUTER.includes(location.hostname);

/** Whether the menu has a way to change the panel. On the computer that made the build, only once a panel has been stored. */
export const canChangePanel = (): boolean => __DEV_COMMIT__ !== '' || (offered() && readStored(WORD_PANEL_KEY) !== null);

const arrangements = keptSetting<StoredArrangements>(
  WORD_PANEL_KEY,
  onceChosen({
    read: (stored) => readArrangements(parsed(stored)),
    write: (value) => JSON.stringify(value),
  }),
);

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

/** Whether the definition waits until the reader asks for it: a choice in Settings holds with a panel of the reader's own too. */
export function definitionWaits(language: string): boolean {
  if (definitionShown.value === 'tap') return true;
  const own = ownArrangement(language);
  return own !== null && definitionPlace(own) === 'asked';
}

/** While the reader changes the panel: what was stored when they began, which Undo gives back. Null at other times. */
const changingFrom = signal<StoredArrangements | null>(null);

export const isChangingPanel = (): boolean => changingFrom.value !== null;

export function beginChangingPanel(): void {
  changingFrom.value = arrangements.peek();
}

export function endChangingPanel(): void {
  changingFrom.value = null;
}

export const panelScope = (language: string): PanelScope => scopeIn(arrangements.value, language);

/** Null for HiLight's own panel. */
export function choosePanel(language: string, panel: PanelArrangement | null, scope: PanelScope = panelScope(language)): void {
  arrangements.value = withPanel(arrangements.peek(), language, panel, scope);
}

export const hasChangedPanel = (): boolean => changingFrom.value !== null && changingFrom.value !== arrangements.value;

export function undoPanelChanges(): void {
  if (changingFrom.value) arrangements.value = changingFrom.value;
}
