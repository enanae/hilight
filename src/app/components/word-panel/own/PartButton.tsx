import type { JSX } from 'preact';
import type { AreaName } from '../../../../word-panel/panel';
import type { ButtonLook, PartId } from '../../../../word-panel/parts';
import { ACTION_KEYS } from '../../../action-keys';
import { reader } from '../../../book-reader';
import { closePopup } from '../../../phrase-selection';
import { stepWord } from '../../../word-mode';
import { Icon } from '../../Icon';
import { asSheet } from '../../popup-place';
import { CloseButton, NextWordButton, PreviousWordButton, StepWord } from '../PanelControls';
import { WordPanelIcon } from '../WordPanelIcon';
import { isPlainButton, openedPart, opensHere, toggleMore, togglePart } from './opened-part';
import type { FacedPart } from './part-faces';
import type { Subject } from './subject';

interface ButtonProps<Id extends PartId = PartId> {
  id: Id;
  look: ButtonLook;
  area: AreaName;
  subject: Subject;
}

/** A button of the reader's own word panel, wherever it stands. */
export function PartButton({ id, look, area, subject }: ButtonProps): JSX.Element | null {
  switch (id) {
    case 'word':
      return null;
    case 'levels':
      return <div class="own-levels">{subject.levels(look !== 'icon')}</div>;
    case 'previous':
      return <PreviousWordButton {...direction()} names={look !== 'icon' || direction().vertical} />;
    case 'next':
      return <NextWordButton {...direction()} onNext={() => stepWord(1)} reaches={look !== 'icon' || direction().vertical ? <StepWord dir={1} /> : <span aria-hidden="true">Next</span>} />;
    case 'close':
      return look === 'icon' ? <CloseIcon /> : <CloseButton keys={!asSheet()} icon={look === 'both'} />;
    case 'listen':
    case 'times':
    case 'phraseTimes':
      return subject.button(id, look);
    default:
      return <FacedButton id={id} look={look} area={area} subject={subject} />;
  }
}

const direction = () => {
  const vertical = reader.vertical?.value === true;
  return { vertical, rtl: !vertical && reader.rtl?.value === true, keys: !asSheet() };
};

function CloseIcon(): JSX.Element {
  return (
    <button type="button" class="panel-nav-close own-close-icon" aria-label="Close" title={`Close (${ACTION_KEYS.close})`} aria-keyshortcuts={ACTION_KEYS.close} onClick={closePopup}>
      <Icon name="close" />
    </button>
  );
}

function FacedButton({ id, look, area, subject }: ButtonProps<FacedPart>): JSX.Element {
  const { name: label, icon, hides = 'Hide', key } = subject.face(id);
  const opens = opensHere(id);
  const isOpen = opens && openedPart(area) === id;
  const press = () => {
    if (id === 'more') return toggleMore(subject);
    if (!opens) return void subject.press[id]?.();
    if (!isOpen) subject.onHold();
    togglePart(area, id);
  };
  return (
    <button
      type="button"
      class={`panel-button own-button own-button-${look}${isPlainButton(id) ? ' own-button-shows' : ''}`}
      aria-label={label}
      title={key ? `${label} (${key.replace(' ', ' or ')})` : label}
      aria-keyshortcuts={key}
      aria-expanded={opens ? isOpen : undefined}
      disabled={subject.isOff(id)}
      onClick={(event) => {
        event.stopPropagation();
        press();
      }}
    >
      {look !== 'name' && <WordPanelIcon name={icon} />}
      {look === 'short' && !isOpen && subject.inShort ? subject.inShort(id, label) : look !== 'icon' && <OwnWidth words={label} now={isOpen ? hides : label} />}
      {/* What only shows something about the word is no filled button: an arrow says that it opens here, and an arrow out that a page opens. */}
      {opens && id !== 'lists' && <Icon name={isOpen ? 'chevron-down' : 'chevron-up'} />}
      {id === 'vocabulary' && look !== 'icon' && <Icon name="out" />}
    </button>
  );
}

/** A button that says "Hide" is as wide as with its own name, so that it stays under the finger. */
function OwnWidth({ words, now }: { words: string; now: string }): JSX.Element {
  if (now === words) return <span>{words}</span>;
  return (
    <span class="own-width">
      <span>{now}</span>
      <span aria-hidden="true">{words}</span>
    </span>
  );
}
