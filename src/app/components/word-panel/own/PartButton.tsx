import type { JSX } from 'preact';
import type { AreaName } from '../../../../word-panel/panel';
import type { ButtonLook, PartId } from '../../../../word-panel/parts';
import { ACTION_KEYS } from '../../../action-keys';
import { reader } from '../../../book-reader';
import { beginChangingPanel } from '../../../own-word-panel';
import { closePopup } from '../../../phrase-selection';
import { stepWord, toggleName } from '../../../word-mode';
import { Icon } from '../../Icon';
import { asSheet } from '../../popup-place';
import { ListenButton, TimesInBook } from '../LowButtons';
import { CloseButton, giveWordLevel, LevelRow, NextWordButton, PreviousWordButton, StepWord, useWordLevel } from '../PanelControls';
import { WordPanelIcon } from '../WordPanelIcon';
import { openedPart, opensHere, togglePart } from './opened-part';
import { PART_FACES, partName, type FacedPart } from './part-faces';
import { FactInShort, type FactId } from './WordFacts';
import { timesHere, type WordHere } from './word-here';

interface ButtonProps<Id extends PartId = PartId> {
  id: Id;
  look: ButtonLook;
  area: AreaName;
  here: WordHere;
}

/** A button of the reader's own word panel, wherever it stands. */
export function PartButton({ id, look, area, here }: ButtonProps): JSX.Element | null {
  const { actions, lang } = here.shown;
  switch (id) {
    case 'word':
      return null;
    case 'levels':
      return <Levels named={look !== 'icon'} here={here} />;
    case 'previous':
      return <PreviousWordButton {...direction()} names={look !== 'icon' || direction().vertical} />;
    case 'next':
      return <NextWordButton {...direction()} onNext={() => stepWord(1)} reaches={look !== 'icon' || direction().vertical ? <StepWord dir={1} /> : <span aria-hidden="true">Next</span>} />;
    case 'close':
      return look === 'icon' ? <CloseIcon /> : <CloseButton keys={!asSheet()} />;
    case 'listen':
      return actions ? <ListenButton say={actions.say} lang={lang} look={look} /> : null;
    case 'times':
      return <TimesInBook times={timesHere() ?? 0} />;
    default:
      return <FacedButton id={id} look={look} area={area} here={here} />;
  }
}

const direction = () => {
  const vertical = reader.vertical?.value === true;
  return { vertical, rtl: !vertical && reader.rtl?.value === true, keys: !asSheet() };
};

function Levels({ named, here: { level } }: { named: boolean; here: WordHere }): JSX.Element {
  const now = useWordLevel(level.word);
  return (
    <div class="own-levels">
      <LevelRow level={now} marks={level.marks} noLevel={level.noLevel} onStopIgnoring={level.onStopIgnoring} label="Word level" onChoose={(chosen) => giveWordLevel(chosen, now)} names={named ? undefined : false} />
    </div>
  );
}

function CloseIcon(): JSX.Element {
  return (
    <button type="button" class="panel-nav-close own-close-icon" aria-label="Close" title={`Close (${ACTION_KEYS.close})`} aria-keyshortcuts={ACTION_KEYS.close} onClick={closePopup}>
      <Icon name="close" />
    </button>
  );
}

function FacedButton({ id, look, area, here }: ButtonProps<FacedPart>): JSX.Element {
  const { shown, level } = here;
  const { icon, hides = 'Hide', key } = PART_FACES[id];
  const opens = opensHere(id);
  const isOpen = opens && openedPart(area) === id;
  const label = partName(id, shown.lang);
  const press = () => {
    if (!opens) return void ACTIONS[id]?.(here);
    // Just before something opens, so that a laptop's card grows upwards and the button stays under the pointer.
    if (!isOpen) shown.actions?.onHold?.();
    togglePart(area, id);
  };
  return (
    <button
      type="button"
      class={`panel-button own-button own-button-${look}${opens && id !== 'lists' ? ' own-button-shows' : ''}`}
      aria-label={label}
      title={key ? `${label} (${key.replace(' ', ' or ')})` : label}
      aria-keyshortcuts={key}
      aria-expanded={opens ? isOpen : undefined}
      disabled={id === 'ignore' && !level.marks}
      onClick={(event) => {
        event.stopPropagation();
        press();
      }}
    >
      {look !== 'name' && <WordPanelIcon name={icon} />}
      {look === 'short' && !isOpen ? <FactInShort id={id as FactId} shown={shown} name={label} /> : look !== 'icon' && <OwnWidth words={label} now={isOpen ? hides : label} />}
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

const ACTIONS: Partial<Record<FacedPart, (here: WordHere) => void>> = {
  fix: ({ shown }) => shown.actions?.onFix?.(),
  vocabulary: ({ shown }) => shown.onVocabulary(),
  ignore: toggleName,
  edit: beginChangingPanel,
  definition: ({ shown }) => shown.onShow(),
};
