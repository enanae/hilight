/** A word on the reader's own panel: what each part says about it, and what its buttons do. */
import type { ComponentChildren, JSX } from 'preact';
import { useState } from 'preact/hooks';
import { hasFamilies } from '../../../../families/families';
import { paradigmLanguage } from '../../../../forms/paradigms';
import type { PartId } from '../../../../word-panel/parts';
import { openBookWords } from '../../../book-words';
import { beginChangingPanel } from '../../../own-word-panel';
import { knownTranslation, targetLanguage } from '../../../../translate/translator';
import { notes } from '../../../../notes/notes';
import { textOf } from '../../../marked-phrase';
import { definition } from '../../../state';
import { toggleName } from '../../../word-mode';
import { DefinitionText } from '../../BookPieces';
import { ListsPicker } from '../../ListsPicker';
import { PhraseTranslation } from '../../PhraseTranslation';
import { ListenButton, TimesInBook, timesSaid } from '../LowButtons';
import { DefinitionOnLine, FormFacts, LateOffers, NameButton, onItsLine, PhraseHere, showsForm, showsParts, WordOnLine, type WordShown } from '../LowLine';
import { giveWordLevel, LevelRow, useWordLevel } from '../PanelControls';
import { WordNote } from '../WordNote';
import { WordPartsLine } from '../WordPartsLine';
import { closeParts } from './opened-part';
import { faceOf } from './part-faces';
import type { Subject } from './subject';
import { FactInFull, FactInShort, FactSample, isFact } from './WordFacts';

/** What the level buttons need: whether the word takes a level, and why where it takes none. */
export interface LevelOfWord {
  word: string;
  marks: boolean;
  noLevel: string | null;
  onStopIgnoring: (() => void) | null;
}

export interface WordHere {
  shown: WordShown;
  level: LevelOfWord;
}

export function wordSubject(here: WordHere): Subject {
  const { shown, level } = here;
  const { word, lang, actions } = shown;
  return {
    kind: 'word',
    name: word,
    lang,
    covered: shown.covered,
    says: (id) => SAYS[id]?.(shown) ?? true,
    onLine: (id, on) => onLine(id, on, shown),
    underLine: (on) => on('wordParts') && showsParts(shown) && <WordPartsLine parts={shown.parts!} lang={lang} />,
    inFull: (id, asked) => (isFact(id) ? <FactInFull id={id} shown={shown} asked={asked} /> : IN_FULL[id]?.(shown)),
    sample: (id) => (isFact(id) ? <FactSample id={id} shown={shown} /> : SAMPLES[id]?.(shown)),
    face: (id) => faceOf(id, lang),
    inShort: (id, name) => (isFact(id) ? <FactInShort id={id} shown={shown} name={name} /> : <span>{name}</span>),
    button(id, look) {
      if (id === 'listen') return actions ? <ListenButton say={actions.say} lang={lang} look={look} /> : null;
      return id === 'times' ? <TimesInBook times={timesHere() ?? 0} /> : null;
    },
    press: {
      fix: () => actions?.onFix?.(),
      vocabulary: shown.onVocabulary,
      ignore: toggleName,
      edit: beginChangingPanel,
      definition: shown.onShow,
    },
    isOff: (id) => id === 'ignore' && !level.marks,
    levels: (named) => <Levels named={named} level={level} />,
    offers: (
      <>
        {shown.name?.kind === 'run' && <NameButton name={shown.name} />}
        <LateOffers shown={shown} />
      </>
    ),
    onResize: () => actions?.onResize(),
    onHold: (hasNewFoot) => actions?.onHold?.(hasNewFoot),
  };
}

/**
 * How often the word is in the open book (Ane, 27 Dec 2026), in every form where a language pack knows its dictionary form.
 * Nothing is counted here: the book's words are counted once, soon after it opens (book-words.ts), and this looks the
 * word up. Null until then, and for a name, which is in no count.
 */
const timesHere = (): number | null => openBookWords()?.get(definition.value?.word ?? '') ?? null;

/** A part that is not here always has something to say. While the word is looked up, its definitions keep their place. */
const SAYS: Partial<Record<PartId, (shown: WordShown) => boolean>> = {
  sentence: ({ actions }) => (actions?.sentence ?? null) !== null,
  definitions: ({ senses = [], result }) => senses.length > 0 || result === null,
  inPhrase: ({ marked, expression, name }) => !name && !!(marked ?? expression),
  wordParts: ({ parts }) => !!parts,
  article: ({ facts }) => !!facts.article,
  dictionaryForm: ({ facts }) => !!(facts.base || facts.plural || facts.after),
  times: () => timesHere() !== null,
  forms: ({ lang }) => paradigmLanguage(lang) !== null,
  family: ({ lang }) => hasFamilies(lang),
};

function onLine(id: PartId, on: (id: PartId) => boolean, shown: WordShown): JSX.Element | null {
  if (id === 'definition') return <DefinitionOnLine shown={shown} />;
  if (id === 'word') return <WordOnLine shown={shown} article={on('article')} />;
  if (onItsLine(shown).run !== null) return null;
  if (id === 'dictionaryForm') return <FormFacts facts={on('article') ? shown.facts : { ...shown.facts, article: null }} lang={shown.lang} showsBase={showsForm(shown)} />;
  return id === 'times' ? <Times /> : null;
}

const IN_FULL: Partial<Record<PartId, (shown: WordShown) => ComponentChildren>> = {
  sentence: ({ actions }) => actions?.sentence && <PhraseTranslation text={actions.sentence} noun="sentence" onResize={actions.onResize} compact />,
  definitions: (shown) => <Definitions shown={shown} />,
  note: ({ actions }) => actions?.lists && <WordNote key={actions.lists.item} word={actions.lists.item} language={actions.lists.lang} />,
  lists: ({ actions }) => actions?.lists && <ListsPicker lang={actions.lists.lang} item={actions.lists.item} onResize={actions.onResize} onClose={closeParts} />,
  inPhrase: (shown) => <PhraseHere shown={shown} />,
  definition: (shown) => <DefinitionOnLine shown={shown} />,
  article: ({ facts, word, lang }) => (
    <span class="book-lang" lang={lang}>
      {facts.article} {facts.base ?? word}
    </span>
  ),
  dictionaryForm: ({ facts, lang }) => <FormFacts facts={facts} lang={lang} showsBase />,
  wordParts: ({ parts, lang }) => parts && <WordPartsLine parts={parts} lang={lang} />,
  times: () => <Times />,
};

/** The sentence is not translated only to be an example here, as that may ask for a download. */
const SAMPLES: Partial<Record<PartId, (shown: WordShown) => ComponentChildren>> = {
  sentence: ({ actions, lang }) => actions?.sentence && knownTranslation(actions.sentence, lang, targetLanguage(lang)),
  definitions: ({ senses = [] }) => senses.map(({ text }) => text).join('; '),
  definition: ({ senses = [] }) => senses[0]?.text,
  note: ({ actions }) => actions?.lists && notes.get(actions.lists.lang, actions.lists.item),
  inPhrase: ({ marked, expression }) => (marked ? textOf(marked.phrase.line) : expression?.text),
  article: ({ facts }) => facts.article,
  dictionaryForm: ({ facts }) => facts.base ?? facts.plural ?? facts.after,
  wordParts: ({ parts }) => (parts?.kind === 'parts' ? parts.parts.map(({ text, meaning }) => text || meaning).join(' + ') : null),
  times: () => <Times />,
};

function Times(): JSX.Element | null {
  const times = timesHere();
  return times === null ? null : <span class="own-panel-times">{timesSaid(times)}</span>;
}

function Levels({ named, level }: { named: boolean; level: LevelOfWord }): JSX.Element {
  const now = useWordLevel(level.word);
  return <LevelRow level={now} marks={level.marks} noLevel={level.noLevel} onStopIgnoring={level.onStopIgnoring} label="Word level" onChoose={(chosen) => giveWordLevel(chosen, now)} names={named ? undefined : false} />;
}

/** How many definitions are shown before the reader asks for the rest. */
const FIRST = 3;

function Definitions({ shown: { word, lang, senses = [], actions } }: { shown: WordShown }): JSX.Element {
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
