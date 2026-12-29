/**
 * The choices for the word panel, under the panel itself on a phone: a ready-made panel to start from, the size of the letters, and
 * whether the choice is for one language or for all (Ane, 27 Dec 2026). The panel above them is the real one, so a choice
 * is seen as it is made. It grows upwards, and the choices stay under the finger.
 */
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import type { LetterSize, Panel } from '../../../../word-panel/panel';
import { STARTING_NAMES, STARTING_PANELS, type StartingName } from '../../../../word-panel/starting-panels';
import type { PanelScope } from '../../../../word-panel/stored-panels';
import { languageName } from '../../../languages';
import { chooseLetterSize, choosePanel, choosePanelScope, endChangingPanel, hasChangedPanel, isChangingPanel, ownPanel, panelScope, undoPanelChanges } from '../../../own-word-panel';
import { PickOne } from '../../PickOne';
import { PanelPicture } from './PanelPicture';

const NAMES: Record<StartingName, string> = { small: 'Small', standard: 'Standard', full: 'Full' };
const SIZES: readonly LetterSize[] = [0, 1, 2, 3];
const SIZE_NAMES = ['Small', 'Medium', 'Large', 'Largest'] as const;

/** The choices go with the panel: whatever closed it, the next word opens without them. */
export function useChangingEndsWith(panelOpen: boolean): void {
  useEffect(() => {
    if (!panelOpen) endChangingPanel();
  }, [panelOpen]);
}

/** `card`: a card of its own at the end of the bottom bar, where the menu opened it, beside a word's card on a computer. */
export function ChangePanel({ language, card = false }: { language: string; card?: boolean }): JSX.Element | null {
  if (!isChangingPanel()) return null;
  const own = ownPanel(language);
  return (
    <section class={card ? 'change-panel change-panel-card' : 'hl-popup-controls change-panel'} aria-label="Change the word panel">
      <PickOne
        label="Word panel"
        class="change-panel-choices"
        value={own && startingName(own)}
        onChange={(name: StartingName) => choosePanel(language, STARTING_PANELS[name])}
        options={STARTING_NAMES.map((value) => ({ value, label: NAMES[value], detail: <PanelPicture panel={STARTING_PANELS[value]} /> }))}
      />
      <LetterSizes size={own?.letters ?? 1} onChange={(letters) => chooseLetterSize(language, letters)} />
      <PickOne
        label="Which books it is for"
        value={panelScope(language)}
        onChange={(scope: PanelScope) => choosePanelScope(language, scope)}
        options={[
          { value: 'all', label: 'All languages' },
          { value: 'language', label: `Only ${languageName(language)}` },
        ]}
      />
      <div class="change-panel-end">
        <button type="button" class="btn btn-secondary" disabled={!hasChangedPanel()} onClick={undoPanelChanges}>
          Undo
        </button>
        <button type="button" class="btn btn-primary" onClick={endChangingPanel}>
          Done
        </button>
      </div>
    </section>
  );
}

/** Which of the panels that come with HiLight this is, whatever the size of its letters; null for one the reader has arranged. */
const startingName = (panel: Panel): StartingName | null => STARTING_NAMES.find((name) => JSON.stringify({ ...STARTING_PANELS[name], letters: panel.letters }) === JSON.stringify({ ...panel })) ?? null;

function LetterSizes({ size, onChange }: { size: LetterSize; onChange(size: LetterSize): void }): JSX.Element {
  return (
    <div class="change-panel-size">
      <p class="try-label">Text size on the panel</p>
      <PickOne
        label="Text size on the panel"
        value={size}
        onChange={onChange}
        options={SIZES.map((value) => ({
          value,
          label: <span aria-hidden="true">A</span>,
          labelClass: `change-panel-letter-${value}`,
          detail: <span class="visually-hidden">{SIZE_NAMES[value]}</span>,
          title: SIZE_NAMES[value],
        }))}
      />
    </div>
  );
}
