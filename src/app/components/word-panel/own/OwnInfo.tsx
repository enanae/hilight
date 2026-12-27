import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { underMore, type InfoId, type PanelArrangement } from '../../../../word-panel/arrangement';
import { DefinitionText } from '../../BookPieces';
import { ListsPicker } from '../../ListsPicker';
import { PhraseTranslation } from '../../PhraseTranslation';
import type { LowActions } from '../LowLine';
import type { Sense } from '../senses';
import { closePart, openedPart } from './opened-part';
import { SingleButton } from './SingleButton';

/**
 * What is read under the word in the reader's own panel: the information shown for every word, then what a button has
 * opened. It stands above every button, so that the panel grows upwards and the buttons stay under the finger.
 */
export function OwnInfo({ own, word, lang, senses, actions }: { own: PanelArrangement; word: string; lang: string; senses: readonly Sense[]; actions: LowActions }): JSX.Element | null {
  const opened = openedPart();
  const more = opened === 'more' ? underMore(own) : null;
  const shown: InfoId[] = [...own.always, ...(more?.info ?? [])];
  if ((opened === 'sentence' || opened === 'definitions') && !shown.includes(opened)) shown.push(opened);
  const { sentence, onResize, lists } = actions;
  useEffect(onResize, [shown.join(), opened, senses.length]);
  if (shown.length === 0 && opened === null) return null;
  return (
    <div class="own-panel-info" onClick={(event) => event.stopPropagation()}>
      {shown.map((id) =>
        id === 'sentence' ? (
          sentence !== null && (
            <div key={id} class="own-panel-part">
              <PhraseTranslation text={sentence} noun="sentence" onResize={onResize} compact />
            </div>
          )
        ) : (
          <Definitions key={id} senses={senses} word={word} lang={lang} />
        ),
      )}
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
