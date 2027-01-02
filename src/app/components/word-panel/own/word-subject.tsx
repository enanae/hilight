/** A word on the reader's own panel: what each part says about it, and what its buttons do. */
import type { ComponentChildren, JSX } from 'preact';
import { useState } from 'preact/hooks';
import { hasFamilies } from '../../../../families/families';
import { paradigmLanguage } from '../../../../forms/paradigms';
import type { PartId } from '../../../../word-panel/parts';
import { verbPartsText } from '../../../../families/verb-parts';
import { openBookWords } from '../../../book-words';
import { levelForms } from '../../../../vocab/level-forms';
import { vocabulary } from '../../../../vocab/vocabulary';
import { knownTranslation, targetLanguage } from '../../../../translate/translator';
import { notes } from '../../../../notes/notes';
import { textOf } from '../../../marked-phrase';
import { ignoredInFocus } from '../../../ignored-here';
import { definition, language } from '../../../state';
import { toggleIgnore } from '../../../word-mode';
import { DefinitionText } from '../../BookPieces';
import { ListsPicker } from '../../ListsPicker';
import { PhraseTranslation } from '../../PhraseTranslation';
import { ListenButton, TimesInBook, timesSaid } from '../LowButtons';
import { DefinitionOnLine, factsBesideParts, FormFacts, hasParts, LateOffers, onItsLine, PartsOfWord, PhraseHere, showsForm, showsParts, WholeNameButton, WordOnLine, type WordShown } from '../LowLine';
import { giveWordLevel, IgnoredLine, LevelRow, useWordLevel } from '../PanelControls';
import { whyNoLevel, wordMarks } from '../word-level';
import { WordNote } from '../WordNote';
import { beginEditing } from './moves-on-screen';
import { closeParts } from './opened-part';
import { faceOf } from './part-faces';
import type { Subject } from './subject';
import { FactInFull, FactInShort, FactSample, isFact, type FactId } from './WordFacts';

export interface WordHere {
  shown: WordShown;
  /** The word as its level is kept. */
  key: string;
}

export function wordSubject(here: WordHere): Subject {
  const { shown, key } = here;
  const { word, lang, actions } = shown;
  return {
    kind: 'word',
    name: word,
    lang,
    covered: shown.covered,
    says: (id) => READ[id]?.isHere?.(shown) ?? true,
    onLine: (id, on) => onLine(id, on, shown),
    underLine: (on) => on('wordParts') && showsParts(shown) && <PartsOfWord shown={shown} />,
    inFull: (id, asked) => READ[id]?.full(shown, asked),
    sample: (id) => READ[id]?.sample(shown),
    face: (id) => (id === 'ignore' && ignoredInFocus() ? { ...faceOf(id, lang), name: 'Undo' } : faceOf(id, lang)),
    inShort: (id, name) => (isFact(id) ? <FactInShort id={id} shown={shown} name={name} /> : <span>{name}</span>),
    button(id, look) {
      if (id === 'listen') return actions ? <ListenButton say={actions.say} lang={lang} look={look} /> : null;
      return id === 'times' ? <TimesInBook times={timesHere() ?? 0} /> : null;
    },
    press: {
      fix: () => actions?.onFix?.(),
      vocabulary: shown.onVocabulary,
      ignore: toggleIgnore,
      edit: beginEditing,
      definition: shown.onShow,
    },
    isOff: (id) => id === 'ignore' && !wordMarks(key),
    levels: (named) => <Levels named={named} word={key} />,
    offers: (
      <>
        {shown.name?.kind === 'run' && <WholeNameButton onName={shown.name.onName} />}
        <LateOffers shown={shown} />
        <IgnoredLine />
      </>
    ),
    onResize: () => actions?.onResize(),
    onHold: (hasNewFoot) => actions?.onHold?.(hasNewFoot),
  };
}

/**
 * How often the word is in the open book (Ane, 27 Dec 2026), in all its forms: those with the same level as it, as
 * Vocabulary's list adds them ("favorece" and "favoreciera" were each said to be there once, Ane, 31 Dec).
 * The book's words are counted once, soon after it opens (book-words.ts). Null until then, and for a name, which is in
 * no count.
 */
function timesHere(): number | null {
  const words = openBookWords();
  const word = definition.value?.word;
  if (!words || !word) return null;
  const lang = language.value;
  const base = vocabulary.levelWord(lang, word);
  const forms = [...new Set([word, base, ...(levelForms.relatedForms?.(lang, base) ?? [])])].filter((form) => vocabulary.levelWord(lang, form) === base);
  return forms.reduce((sum, form) => sum + (words.get(form) ?? 0), 0) || null;
}

function onLine(id: PartId, on: (id: PartId) => boolean, shown: WordShown): JSX.Element | null {
  if (id === 'definition') return <DefinitionOnLine shown={shown} />;
  if (id === 'word') return <WordOnLine shown={shown} article={on('article')} />;
  if (onItsLine(shown).run !== null) return null;
  const facts = on('wordParts') ? factsBesideParts(shown) : shown.facts;
  if (id === 'dictionaryForm') return <FormFacts facts={on('article') ? facts : { ...facts, article: null }} lang={shown.lang} showsBase={showsForm(shown)} />;
  return id === 'times' ? <Times /> : null;
}

/** A part that can be read. */
interface Read {
  /** Whether it has anything to say about this word; absent where it always has. */
  isHere?(shown: WordShown): boolean;
  full(shown: WordShown, asked: boolean): ComponentChildren;
  /** A line of it, for the list of what can be added. */
  sample(shown: WordShown): ComponentChildren;
}

const fact = (id: FactId, isHere?: Read['isHere']): Read => ({
  ...(isHere && { isHere }),
  full: (shown, asked) => <FactInFull id={id} shown={shown} asked={asked} />,
  sample: (shown) => <FactSample id={id} shown={shown} />,
});

const READ: Partial<Record<PartId, Read>> = {
  sentence: {
    isHere: ({ actions }) => (actions?.sentence ?? null) !== null,
    full: ({ actions }) => actions?.sentence && <PhraseTranslation text={actions.sentence} noun="sentence" onResize={actions.onResize} compact />,
    // It is not translated only to be an example here, as that may ask for a download.
    sample: ({ actions, lang }) => actions?.sentence && knownTranslation(actions.sentence, lang, targetLanguage(lang)),
  },
  definitions: {
    // While the word is looked up, they keep their place.
    isHere: ({ senses = [], result }) => senses.length > 0 || result === null,
    full: (shown) => <Definitions shown={shown} />,
    sample: ({ senses = [] }) => senses.map(({ text }) => text).join('; '),
  },
  definition: {
    full: (shown) => <DefinitionOnLine shown={shown} />,
    sample: ({ senses = [] }) => senses[0]?.text,
  },
  note: {
    full: ({ actions }) => actions?.lists && <WordNote key={actions.lists.item} word={actions.lists.item} language={actions.lists.lang} />,
    sample: ({ actions }) => actions?.lists && notes.get(actions.lists.lang, actions.lists.item),
  },
  lists: {
    full: ({ actions }) => actions?.lists && <ListsPicker lang={actions.lists.lang} item={actions.lists.item} onResize={actions.onResize} onClose={closeParts} />,
    sample: () => null,
  },
  inPhrase: {
    isHere: ({ marked, expression, name }) => !name && !!(marked ?? expression),
    full: (shown) => <PhraseHere shown={shown} />,
    sample: ({ marked, expression }) => (marked ? textOf(marked.phrase.line) : expression?.text),
  },
  article: {
    isHere: ({ facts }) => !!facts.article,
    full: ({ facts, word, lang }) => (
      <span class="book-lang" lang={lang}>
        {facts.article} {facts.base ?? word}
      </span>
    ),
    sample: ({ facts }) => facts.article,
  },
  dictionaryForm: {
    isHere: ({ facts }) => !!(facts.base || facts.plural || facts.after),
    full: ({ facts, lang }) => <FormFacts facts={facts} lang={lang} showsBase />,
    sample: ({ facts }) => facts.base ?? facts.plural ?? facts.after,
  },
  wordParts: {
    isHere: hasParts,
    full: (shown) => <PartsOfWord shown={shown} />,
    // Text alone: it stands inside a button, and the ongoing verb is a button of its own.
    sample: ({ parts, verbParts }) => [parts?.kind === 'parts' ? parts.parts.map(({ text, meaning }) => text || meaning).join(' + ') : null, verbParts && verbPartsText(verbParts)].filter(Boolean).join('; ') || null,
  },
  times: { isHere: () => timesHere() !== null, full: () => <Times />, sample: () => <Times /> },
  forms: fact('forms', ({ lang }) => paradigmLanguage(lang) !== null),
  family: fact('family', ({ lang }) => hasFamilies(lang)),
  history: fact('history'),
};

function Times(): JSX.Element | null {
  const times = timesHere();
  return times === null ? null : <span class="own-panel-times">{timesSaid(times)}</span>;
}

function Levels({ named, word }: { named: boolean; word: string }): JSX.Element {
  const now = useWordLevel(word);
  return <LevelRow level={now} marks={wordMarks(word)} noLevel={whyNoLevel(word)} label="Word level" onChoose={(chosen) => giveWordLevel(chosen, now)} names={named ? undefined : false} />;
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
