/**
 * Under "Panel and text size": a ready-made panel to start from, the size of the letters, and whether the choice is for one
 * language or for all (Ane, 27 Dec 2026). The panel below is the real one, so a choice is seen as it is made.
 */
import type { JSX } from 'preact';
import type { LetterSize, Panel } from '../../../../word-panel/panel';
import { STARTING_NAMES, STARTING_PANELS, type StartingName } from '../../../../word-panel/starting-panels';
import type { PanelScope } from '../../../../word-panel/stored-panels';
import { languageName } from '../../../languages';
import { chooseLetterSize, choosePanel, choosePanelScope, ownPanel, panelScope } from '../../../own-word-panel';
import { PickOne } from '../../PickOne';
import { PanelPicture } from './PanelPicture';

const NAMES: Record<StartingName, string> = { small: 'Small', standard: 'Standard', full: 'Full' };
const SIZES: readonly LetterSize[] = [0, 1, 2, 3];
const SIZE_NAMES = ['Small', 'Medium', 'Large', 'Largest'] as const;

export function PanelChoices({ language }: { language: string }): JSX.Element {
  const own = ownPanel(language);
  return (
    <>
      <PickOne
        label="Word panel"
        class="panel-choices"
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
    </>
  );
}

/** Which of the panels that come with HiLight this is, whatever the size of its letters; null for one the reader has arranged. */
const startingName = (panel: Panel): StartingName | null => STARTING_NAMES.find((name) => JSON.stringify({ ...STARTING_PANELS[name], letters: panel.letters }) === JSON.stringify({ ...panel })) ?? null;

function LetterSizes({ size, onChange }: { size: LetterSize; onChange(size: LetterSize): void }): JSX.Element {
  return (
    <div>
      <p class="try-label">Text size on the panel</p>
      <PickOne
        label="Text size on the panel"
        value={size}
        onChange={onChange}
        options={SIZES.map((value) => ({
          value,
          label: <span aria-hidden="true">A</span>,
          labelClass: `panel-choices-letter-${value}`,
          detail: <span class="visually-hidden">{SIZE_NAMES[value]}</span>,
          title: SIZE_NAMES[value],
        }))}
      />
    </div>
  );
}
