/**
 * The reader's own word panel: the panel for the open book's language, and what is changed while the reader arranges it.
 */
import { signal } from '@preact/signals';
import type { LetterSize, Panel } from '../word-panel/panel';
import { lookIn } from '../word-panel/panel';
import { isButton } from '../word-panel/parts';
import { STARTING_PANELS } from '../word-panel/starting-panels';
import { choicesIn, panelIn, readPanels, scopeIn, withChange, withChoice, withLetterSize, withoutSaved, withSaved, withScope, writePanels, type Choice, type PanelScope, type StoredPanels } from '../word-panel/stored-panels';
import { keptSetting, onceChosen } from '../kept-setting';
import { definitionShown } from './word-sheet';

export const WORD_PANEL_KEY = 'hilight-word-panel';

const panels = keptSetting<StoredPanels>(
  WORD_PANEL_KEY,
  onceChosen({
    read: (stored) => readPanels(parsed(stored)),
    write: writePanels,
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
export const ownPanel = (language: string): Panel | null => panelIn(panels.value, language);

/** Whether the definition waits until the reader asks for it: a choice in Settings holds with a panel of the reader's own too. */
export function definitionWaits(language: string): boolean {
  const own = ownPanel(language);
  const look = own && lookIn(own, 'definition');
  return definitionShown.value === 'tap' || (look !== null && isButton(look));
}

/** While the reader edits the panel: what was stored before each change, which Undo gives back one at a time. Null at other times. */
const changes = signal<readonly StoredPanels[] | null>(null);

export const isChangingPanel = (): boolean => changes.value !== null;

export function beginChangingPanel(): void {
  changes.value ??= [];
}

export function endChangingPanel(): void {
  changes.value = null;
}

/** The panel to draw: the reader's own, or while it is edited for the first time the one that HiLight suggests. */
export const panelToDraw = (language: string): Panel | null => ownPanel(language) ?? (isChangingPanel() ? STARTING_PANELS.standard : null);

export const panelScope = (language: string): PanelScope => scopeIn(panels.value, language);

/** Every panel the reader can choose, HiLight's first. */
export const panelChoices = (language: string): Choice[] => choicesIn(panels.value, language);

/** The other languages whose books have a panel of their own. */
export const languagesWithOwnPanel = (language: string): string[] => Object.keys(panels.value.only ?? {}).filter((other) => other !== language);

function keep(next: StoredPanels): void {
  if (changes.value) changes.value = [...changes.value, panels.peek()];
  panels.value = next;
}

/** The reader has moved, added or taken away something. */
export const changePanel = (language: string, panel: Panel): void => keep(withChange(panels.peek(), language, panel));

export const choosePanel = (language: string, panel: Panel): void => keep(withChoice(panels.peek(), language, panel));

export const chooseLetterSize = (language: string, letters: LetterSize): void => keep(withLetterSize(panels.peek(), language, letters));

export const choosePanelScope = (language: string, scope: PanelScope): void => keep(withScope(panels.peek(), language, scope));

/** Save the panel in use with a name; `instead`: the name it had. */
export const savePanel = (language: string, name: string, instead?: string): void => keep(withSaved(panels.peek(), language, name, instead));

export const deleteSavedPanel = (name: string): void => keep(withoutSaved(panels.peek(), name));

export const hasChangedPanel = (): boolean => (changes.value?.length ?? 0) > 0;

/** Takes back the last change. */
export function undoPanelChange(): void {
  const before = changes.value?.at(-1);
  if (!before) return;
  changes.value = changes.value!.slice(0, -1);
  panels.value = before;
}
