import type { JSX } from 'preact';
import type { ButtonLook, LineButtonId } from '../../../../word-panel/arrangement';
import { ACTION_KEYS } from '../../../action-keys';
import { closePopup } from '../../../phrase-selection';
import { openCardInVocabulary } from '../../../word-in-vocabulary';
import { wordTab } from '../../../panel-state';
import { pressedWordSpan } from '../../../pressed-word';
import { definition, language } from '../../../state';
import { ignoredInFocus } from '../../../ignored-here';
import { toggleIgnore } from '../../../word-mode';
import { Icon } from '../../Icon';
import { asSheet } from '../../popup-place';
import { ListenButton } from '../LowButtons';
import { CloseButton } from '../PanelControls';
import { sentenceWindow } from '../sentence-window';
import { wordMarks } from '../word-level';
import { WordPanelIcon } from '../WordPanelIcon';
import { openedPart, opensAPart, togglePart } from './opened-part';
import { PLAIN_BUTTONS, type PlainButtonId } from './own-look';

/**
 * A button of the reader's own word panel, in a row or on the word's line. `say`: what Listen says; `onHold`: just before
 * something opens, so that a laptop's card grows upwards and the button stays under the pointer.
 */
export function SingleButton({ id, look, say, onHold }: { id: LineButtonId; look: ButtonLook; say: string; onHold?: (() => void) | undefined }): JSX.Element {
  if (id === 'listen') return <ListenButton say={say} lang={language.value} look={look} />;
  if (id === 'close') return look === 'icon' ? <CloseIcon /> : <CloseButton keys={!asSheet()} />;
  return <PlainButton id={id} look={look} onHold={onHold} />;
}

function CloseIcon(): JSX.Element {
  return (
    <button type="button" class="panel-nav-close own-close-icon" aria-label="Close" title={`Close (${ACTION_KEYS.close})`} aria-keyshortcuts={ACTION_KEYS.close} onClick={closePopup}>
      <Icon name="close" />
    </button>
  );
}

function PlainButton({ id, look, onHold }: { id: PlainButtonId; look: ButtonLook; onHold?: (() => void) | undefined }): JSX.Element {
  const { name, hides, icon, key } = PLAIN_BUTTONS[id];
  const isOpen = opensAPart(id) && openedPart() === id;
  const label = id === 'ignore' && ignoredInFocus() ? 'Undo' : name(language.value);
  const press = () => {
    if (opensAPart(id)) {
      if (!isOpen) onHold?.();
      togglePart(id);
    } else {
      ACTIONS[id]();
    }
  };
  return (
    <button
      type="button"
      class={`panel-button own-button own-button-${icon ? look : 'text'}${opensAPart(id) && id !== 'list' ? ' own-button-shows' : ''}`}
      aria-label={label}
      title={key ? `${label} (${key.replace(' ', ' or ')})` : label}
      aria-keyshortcuts={key}
      aria-expanded={opensAPart(id) ? isOpen : undefined}
      disabled={(id === 'ignore' && !takesLevel()) || (id === 'sentence' && !hasSentence())}
      onClick={(event) => {
        event.stopPropagation();
        press();
      }}
    >
      {icon && look !== 'text' && <WordPanelIcon name={icon} />}
      {(look !== 'icon' || !icon) && <span>{(isOpen && hides) || label}</span>}
      {/* What only shows something about the word is no filled button: an arrow says that it opens here, and an arrow out that a page opens. */}
      {opensAPart(id) && id !== 'list' && <Icon name={isOpen ? 'chevron-down' : 'chevron-up'} />}
      {id === 'page' && <Icon name="out" />}
    </button>
  );
}

const ACTIONS = {
  fix: () => void (wordTab.value = 'fix'),
  page: openCardInVocabulary,
  ignore: toggleIgnore,
};

/** A word that takes no level is never counted, so there is nothing to ignore. */
function takesLevel(): boolean {
  const word = definition.value?.word;
  return word !== undefined && wordMarks(word);
}

function hasSentence(): boolean {
  const span = pressedWordSpan();
  return span !== null && sentenceWindow(span, language.value) !== null;
}
