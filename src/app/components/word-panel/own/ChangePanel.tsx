/**
 * The choices for the word panel, under the panel itself on a phone: a ready-made panel to start from, the size of the letters, and
 * whether the choice is for one language or for all (Ane, 27 Dec 2026). The panel above them is the real one, so a choice
 * is seen as it is made. It grows upwards, and the choices stay under the finger.
 */
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import type { LetterSize, PanelArrangement, PanelScope } from '../../../../word-panel/arrangement';
import { READY_MADE, readyMadeName, type ReadyMadeName } from '../../../../word-panel/ready-made';
import { languageName } from '../../../languages';
import { choosePanel, endChangingPanel, hasChangedPanel, isChangingPanel, ownArrangement, panelScope, undoPanelChanges } from '../../../own-word-panel';
import { PickOne } from '../../PickOne';
import { PanelPicture } from './PanelPicture';

type Choice = ReadyMadeName | 'now';

const CHOICES: readonly { value: Choice; name: string }[] = [
  { value: 'now', name: 'Classic' },
  { value: 'less', name: 'Small' },
  { value: 'usual', name: 'Standard' },
  { value: 'more', name: 'Full' },
  { value: 'large', name: 'Large letters' },
];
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
  const own = ownArrangement(language);
  return (
    <section class={card ? 'change-panel change-panel-card' : 'hl-popup-controls change-panel'} aria-label="Change the word panel">
      <PickOne
        label="Word panel"
        class="change-panel-choices"
        value={own ? readyMadeName(own) : 'now'}
        onChange={(choice: Choice) => choosePanel(language, choice === 'now' ? null : READY_MADE[choice])}
        options={CHOICES.map(({ value, name }) => ({ value, label: name, detail: <PanelPicture panel={value === 'now' ? null : READY_MADE[value]} /> }))}
      />
      <div class="change-panel-sizes">
        <LetterSizes name="Size of the word" own={own} size={own?.wordSize} onChange={(wordSize) => own && choosePanel(language, { ...own, wordSize })} book />
        <LetterSizes name="Size of other text" own={own} size={own?.textSize} onChange={(textSize) => own && choosePanel(language, { ...own, textSize })} />
      </div>
      <PickOne
        label="Which books it is for"
        value={panelScope(language)}
        onChange={(scope: PanelScope) => choosePanel(language, own, scope)}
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

/** Only for a panel of the reader's own: HiLight's has the sizes chosen under Text. */
function LetterSizes({ name, own, size, onChange, book = false }: { name: string; own: PanelArrangement | null; size: LetterSize | undefined; onChange(size: LetterSize): void; book?: boolean }): JSX.Element {
  return (
    <div class="change-panel-size">
      <p class="try-label">{name}</p>
      <PickOne
        label={name}
        value={size ?? null}
        onChange={onChange}
        options={SIZES.map((value) => ({
          value,
          label: <span aria-hidden="true">A</span>,
          labelClass: `change-panel-letter-${value}${book ? ' change-panel-letter-book' : ''}`,
          detail: <span class="visually-hidden">{SIZE_NAMES[value]}</span>,
          title: SIZE_NAMES[value],
          disabled: own === null,
        }))}
      />
    </div>
  );
}
