/**
 * The reader's own word panel: whether this site offers one, and the panel for the open book's language.
 *
 * For now only the dev site has it (Ane, 27 Dec 2026: "we'll iterate more when i've gotten to test it out in the dev
 * browser for a bit"), and a build opened on the computer that made it, where the tests run. On the published site the
 * word panel is HiLight's own whatever is stored. Ane decides when readers get it: `offered` is the one place to change.
 */
import { signal } from '@preact/signals';
import type { LetterSize, Panel } from '../word-panel/panel';
import { lookIn } from '../word-panel/panel';
import { isButton } from '../word-panel/parts';
import { panelIn, readPanels, scopeIn, withChoice, withLetterSize, withScope, type PanelScope, type StoredPanels } from '../word-panel/stored-panels';
import { keptSetting, onceChosen } from '../kept-setting';
import { readStored } from '../storage';
import { definitionShown } from './word-sheet';

export const WORD_PANEL_KEY = 'hilight-word-panel';

const ON_THIS_COMPUTER: readonly string[] = ['localhost', '127.0.0.1'];

const offered = (): boolean => __DEV_COMMIT__ !== '' || ON_THIS_COMPUTER.includes(location.hostname);

/** Whether the menu has a way to change the panel. On the computer that made the build, only once a panel has been stored. */
export const canChangePanel = (): boolean => __DEV_COMMIT__ !== '' || (offered() && readStored(WORD_PANEL_KEY) !== null);

const panels = keptSetting<StoredPanels>(
  WORD_PANEL_KEY,
  onceChosen({
    read: (stored) => readPanels(parsed(stored)),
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

/** The reader's own panel for books in this language, as it was arranged; null where the word panel is HiLight's own. */
export const ownPanel = (language: string): Panel | null => (offered() ? panelIn(panels.value, language) : null);

/** Whether the definition waits until the reader asks for it: a choice in Settings holds with a panel of the reader's own too. */
export function definitionWaits(language: string): boolean {
  const own = ownPanel(language);
  const look = own && lookIn(own, 'definition');
  return definitionShown.value === 'tap' || (look !== null && isButton(look));
}

/** While the reader changes the panel: what was stored when they began, which Undo gives back. Null at other times. */
const changingFrom = signal<StoredPanels | null>(null);

export const isChangingPanel = (): boolean => changingFrom.value !== null;

export function beginChangingPanel(): void {
  changingFrom.value = panels.peek();
}

export function endChangingPanel(): void {
  changingFrom.value = null;
}

export const panelScope = (language: string): PanelScope => scopeIn(panels.value, language);

export function choosePanel(language: string, panel: Panel): void {
  panels.value = withChoice(panels.peek(), language, panel);
}

export function chooseLetterSize(language: string, letters: LetterSize): void {
  panels.value = withLetterSize(panels.peek(), language, letters);
}

export function choosePanelScope(language: string, scope: PanelScope): void {
  panels.value = withScope(panels.peek(), language, scope);
}

export const hasChangedPanel = (): boolean => changingFrom.value !== null && changingFrom.value !== panels.value;

export function undoPanelChanges(): void {
  if (changingFrom.value) panels.value = changingFrom.value;
}
