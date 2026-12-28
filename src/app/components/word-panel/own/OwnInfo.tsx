import { Fragment, type ComponentChildren, type JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { underMore, type InfoId, type PanelArrangement } from '../../../../word-panel/arrangement';
import { openBookWords } from '../../../book-words';
import { definition } from '../../../state';
import { DefinitionText } from '../../BookPieces';
import { ListsPicker } from '../../ListsPicker';
import { PhraseTranslation } from '../../PhraseTranslation';
import type { LowActions } from '../LowLine';
import type { Sense } from '../senses';
import { closePart, openedPart } from './opened-part';
import { timesSaid } from '../LowButtons';
import { SingleButton } from './SingleButton';

/**
 * What is read under the word in the reader's own panel: the information shown for every word, then what a button has
 * opened. It stands above every button, so that the panel grows upwards and the buttons stay under the finger.
 * While the definition is covered, a sentence that is always shown waits with it: its translation has the answer in it.
 */
export function OwnInfo({ own, word, lang, senses, covered, actions }: { own: PanelArrangement; word: string; lang: string; senses: readonly Sense[]; covered: boolean; actions: LowActions }): JSX.Element | null {
  const opened = openedPart();
  const more = opened === 'more' ? underMore(own) : null;
  const shown: InfoId[] = [...own.always.filter((id) => !(covered && id === 'sentence')), ...(more?.info ?? [])];
  if (opened !== null && opened !== 'more' && opened !== 'list' && !shown.includes(opened)) shown.push(opened);
  const { sentence, onResize, lists } = actions;
  useEffect(onResize, [shown.join(), opened, senses.length]);
  if (shown.length === 0 && opened === null) return null;
  const part: Record<InfoId, () => ComponentChildren> = {
    sentence: () =>
      sentence !== null && (
        <div class="own-panel-part">
          <PhraseTranslation text={sentence} noun="sentence" onResize={onResize} compact />
        </div>
      ),
    definitions: () => <Definitions senses={senses} word={word} lang={lang} />,
    times: () => <TimesOfWord />,
  };
  return (
    <div class="own-panel-info" onClick={(event) => event.stopPropagation()}>
      {shown.map((id) => (
        <Fragment key={id}>{part[id]()}</Fragment>
      ))}
      {opened === 'list' && lists && <ListsPicker lang={lists.lang} item={lists.item} onResize={onResize} onClose={closePart} />}
      {more && more.buttons.length > 0 && (
        <div class="own-panel-more">
          {more.buttons.map((id) => (
            <SingleButton key={id} id={id} look="text" say={actions.say} onHold={actions.onHold} />
          ))}
        </div>
      )}
    </div>
  );
}

function Definitions({ senses, word, lang }: { senses: readonly Sense[]; word: string; lang: string }): JSX.Element | null {
  if (senses.length === 0) return null;
  return (
    <ol class="own-panel-part own-panel-definitions" aria-label="All definitions">
      {senses.map((sense) => (
        <li key={sense.text}>
          <DefinitionText text={sense.text} word={word} lang={lang} />
        </li>
      ))}
    </ol>
  );
}

/**
 * How often the word is in the open book (Ane, 27 Dec 2026), in every form where a language pack knows its dictionary form.
 * Nothing is counted here: the book's words are counted once, soon after it opens (book-words.ts), and this looks the
 * word up. A name is in no count, so nothing is said of it.
 */
function TimesOfWord(): JSX.Element | null {
  const words = openBookWords();
  const times = words?.get(definition.value?.word ?? '');
  if (words !== null && times === undefined) return null;
  return <p class="own-panel-part own-panel-times">{times === undefined ? 'Counting…' : timesSaid(times)}</p>;
}
