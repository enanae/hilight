import type { ComponentChildren, JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { PartId } from '../../../../word-panel/parts';
import { DefinitionText } from '../../BookPieces';
import { ListsPicker } from '../../ListsPicker';
import { PhraseTranslation } from '../../PhraseTranslation';
import { timesSaid } from '../LowButtons';
import { DefinitionOnLine, FormFacts, PhraseHere } from '../LowLine';
import { WordNote } from '../WordNote';
import { WordPartsLine } from '../WordPartsLine';
import { closeParts } from './opened-part';
import { partName, type FacedPart } from './part-faces';
import { FactInFull } from './WordFacts';
import { timesHere, type WordHere } from './word-here';

/** Everything there is to read of a part: shown for every word, opened with its button (`asked`), or under More. */
export function PartInFull({ id, here, asked = false }: { id: PartId; here: WordHere; asked?: boolean }): JSX.Element | null {
  const inside = IN_FULL[id]?.(here, asked);
  if (!inside) return null;
  return (
    <div class="own-panel-part">
      {NAMED.has(id) && <span class="own-panel-part-name">{partName(id as FacedPart, here.shown.lang)}</span>}
      <div class="own-panel-part-text">{inside}</div>
    </div>
  );
}

/** Without the name beside it, a reader could not tell what these are. */
const NAMED: ReadonlySet<PartId> = new Set<PartId>(['sentence', 'definitions', 'forms', 'family', 'history', 'note', 'article', 'dictionaryForm', 'wordParts']);

const IN_FULL: Partial<Record<PartId, (here: WordHere, asked: boolean) => ComponentChildren>> = {
  sentence: ({ shown: { actions } }) => actions?.sentence && <PhraseTranslation text={actions.sentence} noun="sentence" onResize={actions.onResize} compact />,
  definitions: (here) => <Definitions here={here} />,
  forms: ({ shown }, asked) => <FactInFull id="forms" shown={shown} asked={asked} />,
  family: ({ shown }, asked) => <FactInFull id="family" shown={shown} asked={asked} />,
  history: ({ shown }, asked) => <FactInFull id="history" shown={shown} asked={asked} />,
  note: ({ shown: { actions } }) => actions?.lists && <WordNote key={actions.lists.item} word={actions.lists.item} language={actions.lists.lang} />,
  lists: ({ shown: { actions } }) => actions?.lists && <ListsPicker lang={actions.lists.lang} item={actions.lists.item} onResize={actions.onResize} onClose={closeParts} />,
  inPhrase: ({ shown }) => <PhraseHere shown={shown} />,
  definition: ({ shown }) => <DefinitionOnLine shown={shown} />,
  article: ({ shown: { facts, word, lang } }) => (
    <span class="book-lang" lang={lang}>
      {facts.article} {facts.base ?? word}
    </span>
  ),
  dictionaryForm: ({ shown: { facts, lang } }) => <FormFacts facts={facts} lang={lang} showsBase />,
  wordParts: ({ shown: { parts, lang } }) => parts && <WordPartsLine parts={parts} lang={lang} />,
  times: () => <TimesOfWord />,
};

export function TimesOfWord(): JSX.Element | null {
  const times = timesHere();
  return times === null ? null : <span class="own-panel-times">{timesSaid(times)}</span>;
}

/** How many definitions are shown before the reader asks for the rest. */
const FIRST = 3;

function Definitions({ here: { shown: { word, lang, senses = [], actions } } }: { here: WordHere }): JSX.Element {
  const [all, setAll] = useState(false);
  const rest = senses.length > FIRST && !all;
  return (
    <>
      <ol class="own-panel-definitions" aria-label="All definitions">
        {(rest ? senses.slice(0, FIRST) : senses).map((sense) => (
          <li key={sense.text}>
            <DefinitionText text={sense.text} word={word} lang={lang} />
          </li>
        ))}
      </ol>
      {rest && (
        <button
          type="button"
          class="panel-button own-panel-rest"
          onClick={() => {
            actions?.onHold?.();
            setAll(true);
          }}
        >
          Show all {senses.length} definitions
        </button>
      )}
    </>
  );
}
