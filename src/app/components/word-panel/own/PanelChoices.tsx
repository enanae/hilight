/**
 * Under "Panel and text size" (Ane, 29 Dec 2026: "i think one at a time (3)"): an arrow on each side goes from panel to
 * panel, and the panel below is the real one, so each is seen as it is chosen. Then the size of the letters, and for a
 * reader of several languages which books the panel is for.
 */
import type { JSX } from 'preact';
import type { LetterSize } from '../../../../word-panel/panel';
import type { Choice, PanelScope } from '../../../../word-panel/stored-panels';
import { primaryLanguage } from '../../../../text/word-key';
import { languageName } from '../../../languages';
import { chooseLetterSize, choosePanel, choosePanelScope, languagesWithOwnPanel, panelChoices, panelScope, panelToDraw } from '../../../own-word-panel';
import { shelf } from '../../../shelf';
import { Icon } from '../../Icon';
import { PickOne } from '../../PickOne';
import { openInEditor } from './open-in-editor';

const NAMES: Record<Exclude<Choice['from'], 'saved'>, string> = { small: 'Small', standard: 'Standard', full: 'Full', own: 'Your own', earlier: 'Your earlier panel' };
const nameOf = ({ from, name }: Choice): string => (from === 'saved' ? name! : NAMES[from]);

const SIZES: readonly LetterSize[] = [0, 1, 2, 3];
const SIZE_NAMES = ['Small', 'Medium', 'Large', 'Largest'] as const;

interface PanelChoicesProps {
  language: string;
  said?: string | undefined;
  /** Just before the panel is changed. */
  onChange(): void;
}

export function PanelChoices({ language, said, onChange }: PanelChoicesProps): JSX.Element {
  const doing = (change: () => void) => {
    onChange();
    openInEditor.value = { list: 'choices' };
    change();
  };
  return (
    <>
      <OneAtATime language={language} onChoose={({ panel }) => doing(() => choosePanel(language, panel))} />
      <div class="panel-choices-letters">
        <p class="try-label">Text size on the panel</p>
        <PickOne
          label="Text size on the panel"
          value={panelToDraw(language)!.letters}
          onChange={(letters) => doing(() => chooseLetterSize(language, letters))}
          options={SIZES.map((value) => ({
            value,
            label: <span aria-hidden="true">A</span>,
            labelClass: `panel-choices-letter-${value}`,
            detail: <span class="visually-hidden">{SIZE_NAMES[value]}</span>,
            title: SIZE_NAMES[value],
          }))}
        />
      </div>
      <WhichBooks language={language} onChoose={(scope) => doing(() => choosePanelScope(language, scope))} />
      <p class="panel-choices-said" role="status">
        {said}
      </p>
    </>
  );
}

/** The name of the panel in use, a dot for each there is, and the way to the one before and the one after. */
function OneAtATime({ language, onChoose }: { language: string; onChoose(choice: Choice): void }): JSX.Element {
  const choices = panelChoices(language);
  const at = choices.findIndex(({ isNow }) => isNow);
  const now = choices[at]!;
  const step = (by: 1 | -1) => {
    const to = choices[(at + by + choices.length) % choices.length]!;
    return (
      <button type="button" class="panel-choices-round" aria-label={`${by < 0 ? 'Previous' : 'Next'} panel: ${nameOf(to)}`} onClick={() => onChoose(to)}>
        <Icon name={by < 0 ? 'chevron-left' : 'chevron-right'} />
      </button>
    );
  };
  return (
    <div role="group" aria-label="Which panel">
      <div class="panel-choices-steps">
        {step(-1)}
        <div>
          <b role="status">{nameOf(now)}</b>
          <span class="panel-choices-dots" aria-hidden="true">
            {choices.map((one, index) => (
              <i key={index} class={one.isNow ? 'on' : undefined} />
            ))}
          </span>
        </div>
        {step(1)}
      </div>
      {(now.from === 'own' || now.from === 'earlier' || now.from === 'saved') && (
        <button
          type="button"
          class={now.from === 'saved' ? 'panel-choices-round panel-choices-name' : 'panel-choices-name'}
          aria-label={now.from === 'saved' ? `Change the name of ${nameOf(now)}, or delete it` : `Save ${nameOf(now)} with a name`}
          onClick={() => (openInEditor.value = { list: 'name' })}
        >
          {now.from === 'saved' ? <Icon name="tab-fix" /> : 'Save'}
        </button>
      )}
    </div>
  );
}

/** Only for those who read several languages. */
function WhichBooks({ language, onChoose }: { language: string; onChoose(scope: PanelScope): void }): JSX.Element | null {
  const scope = panelScope(language);
  const isOnlyLanguage = shelf.value.every((book) => primaryLanguage(book.language) === primaryLanguage(language));
  if (isOnlyLanguage && scope === 'all') return null;
  const others = languagesWithOwnPanel(language).map((other) => languageName(other));
  return (
    <div>
      <p class="try-label">Use this panel in</p>
      <PickOne
        label="Use this panel in"
        value={scope}
        onChange={(next: PanelScope) => next !== scope && onChoose(next)}
        options={[
          { value: 'all', label: others.length > 0 ? `All books except ${new Intl.ListFormat('en').format(others)} books` : 'All your books' },
          { value: 'language', label: `Only ${languageName(language)} books` },
        ]}
      />
    </div>
  );
}
