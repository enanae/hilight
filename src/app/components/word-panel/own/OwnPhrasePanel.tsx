/** A phrase on the reader's own panel: what each part says about it, and what its buttons do. The panel is the one words have. */
import type { ComponentChildren, JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { PartId } from '../../../../word-panel/parts';
import type { ShownDefinition } from '../../../../phrases/definition';
import type { PhrasePlace } from '../../../../phrases/also-seen';
import type { SavedPhrase } from '../../../../phrases/db';
import type { Level } from '../../../../types';
import type { SlotWord } from '../../../expression-here';
import { mainSense, partsOfPhrase, savedPattern, textOf, type MarkedPhrase } from '../../../marked-phrase';
import { knownTranslation, targetLanguage } from '../../../../translate/translator';
import { beginChangingPanel } from '../../../own-word-panel';
import { PhraseTranslation } from '../../PhraseTranslation';
import { POPUP_NAME_ID } from '../../popup-ids';
import type { BandIgnore } from '../LevelBand';
import { ListenButton, TimesInBook, timesSaid } from '../LowButtons';
import { SlotWordLines, type ShownPattern } from '../LowLine';
import { placeIn } from '../MarkedPhrase';
import { PhraseLine, SentenceInEnglish, WordButtons, WordsWithDefinitions } from '../MarkedPhraseLines';
import { MoreExamples, useExamples, type Example } from '../MoreExamples';
import { LevelRow } from '../PanelControls';
import { PatternCard } from '../PatternCard';
import { ShowDefinitionButton } from '../ShowDefinition';
import { useInEnglish, useTranslationSupport } from '../use-in-english';
import { usePhraseDefinition } from '../use-phrase-definition';
import { OwnPanel, type OwnPanelPlace } from './OwnPanel';
import { faceOf } from './part-faces';
import type { Subject } from './subject';
import { WaitWords } from '../../WaitWords';

export interface PhraseShown {
  text: string;
  lang: string;
  /** The saved phrase; null while it is not saved. */
  row: SavedPhrase | null;
  /** The phrase as it stands on the page, for one the reader has marked. */
  marked: MarkedPhrase | null;
  definition: ShownDefinition | null;
  looking: boolean;
  covered: boolean;
  onShow(): void;
  /** Every place the phrase is in the book; null until found. */
  places: readonly PhrasePlace[] | null;
  sentence: string | null;
  /** A grammar pattern that is not marked, filled in with this sentence. */
  pattern: ShownPattern | null;
  /** The grammar pattern the phrase is, or is an instance of. */
  grammar: { name: string; definition: string } | null;
  /** The words a pattern is built around here. */
  slots: readonly SlotWord[];
  level: { marks: boolean; onChoose(level: Level): void; ignore: BandIgnore };
  onVocabulary: (() => void) | null;
  onTranslated(text: string): void;
  onOwn(text: string): void;
  onResize(): void;
  onHold?: ((hasNewFoot?: boolean) => void) | undefined;
}

export function OwnPhrasePanel({ phrase, ...place }: { phrase: PhraseShown } & OwnPanelPlace): JSX.Element {
  return <OwnPanel {...place} subject={usePhraseSubject(phrase)} />;
}

/** A part of a phrase that can be read. */
interface Read {
  /** Whether it has anything to say about this phrase. */
  isHere: boolean;
  full(): ComponentChildren;
  /** A line of it, for the list of what can be added. */
  sample: ComponentChildren;
}

function usePhraseSubject(phrase: PhraseShown): Subject {
  const { text, lang, row, marked, covered, places, sentence, grammar, slots, level, onVocabulary, onResize } = phrase;
  const found = usePhraseDefinition({ ...phrase, saved: row !== null });
  const examples = useExamples(row, places, marked ? textOf(marked.sentence) : (sentence ?? ''), lang);
  const card = covered ? null : phrase.pattern;
  const times = places?.length ?? 0;
  const { onIgnore, forget } = level.ignore;
  // While the words stand in for the definition, there is no definition to put beside them.
  const standIn = marked !== null && !covered && !found.shown && !found.waiting;
  const definition = covered ? <ShowDefinitionButton onShow={phrase.onShow} /> : found.shown && row && savedPattern(row) ? <Definition text={mainSense(found.shown.shown)} /> : found.onLine;
  const patternName = grammar && <PatternName {...grammar} lang={lang} />;

  const read: Partial<Record<PartId, Read>> = {
    definition: { isHere: !card && !standIn, full: () => definition, sample: found.shown && mainSense(found.shown.shown) },
    sentence: {
      isHere: sentence !== null && !found.needsDownload,
      full: () => sentence && <Sentence sentence={sentence} marked={marked} definition={found.shown} lang={lang} onResize={onResize} />,
      sample: sentence && knownTranslation(sentence, lang, targetLanguage(lang)),
    },
    examples: {
      isHere: row !== null && (examples === null || examples.length > 0),
      full: () => <Examples examples={examples} definition={found.shown} level={row?.level ?? null} lang={lang} onResize={onResize} />,
      sample: examples?.[0] && textOf(examples[0]),
    },
    wordByWord: {
      isHere: !card && (marked !== null || slots.length > 0),
      full: () => (marked ? <WordButtons name={textOf(marked.line)} words={marked.words} lang={lang} /> : <SlotWordLines slots={slots} lang={lang} />),
      sample: (marked ? marked.words.map(({ printed }) => printed) : slots.map(({ word }) => word)).join(', '),
    },
    phraseTimes: { isHere: times > 0, full: () => <span class="own-panel-times">{timesSaid(times)}</span>, sample: timesSaid(times) },
    pattern: { isHere: grammar !== null && !card, full: () => patternName, sample: grammar?.name },
  };
  return {
    kind: 'phrase',
    name: text,
    lang,
    covered,
    says: (id) => read[id]?.isHere ?? true,
    onLine(id) {
      if (id === 'word') return <PhraseItself phrase={phrase} card={card} standsIn={standIn} />;
      return id === 'definition' ? definition : id === 'phraseTimes' ? <TimesInBook times={times} /> : id === 'pattern' ? patternName : null;
    },
    inFull: (id) => read[id]?.full(),
    sample: (id) => read[id]?.sample,
    face(id) {
      const face = faceOf(id, lang);
      if (id === 'more') return { ...face, name: 'More about this phrase' };
      if (id !== 'ignore') return face;
      const { key: _ignores, ...withoutKey } = face;
      return forget ? { ...withoutKey, name: 'Forget phrase' } : { ...face, name: 'Ignore phrase' };
    },
    button: (id, look) => (id === 'listen' ? <ListenButton say={marked ? textOf(marked.line) : card ? spoken(card) : text} lang={lang} look={look} /> : <TimesInBook times={times} />),
    press: {
      edit: beginChangingPanel,
      definition: phrase.onShow,
      ...(onVocabulary && { vocabulary: onVocabulary }),
      ...((forget ?? onIgnore) && { ignore: (forget ?? onIgnore)! }),
    },
    isOff: (id) => (id === 'vocabulary' && !onVocabulary) || (id === 'ignore' && !forget && !onIgnore),
    levels: (named) => <LevelRow level={row?.level ?? null} marks={level.marks} label="Phrase level" onChoose={level.onChoose} names={named ? undefined : false} />,
    offers: (
      <>
        {found.box}
        {found.needs}
        {found.download}
      </>
    ),
    onResize,
    onHold: (hasNewFoot) => phrase.onHold?.(hasNewFoot),
  };
}

const spoken = ({ pieces }: ShownPattern): string => pieces.map((piece) => ('own' in piece ? piece.own : piece.gap)).join('');

/** The phrase, which names the panel: as it stands on the page, with its words explained where it has no definition. */
function PhraseItself({ phrase: { text, lang, row, marked }, card, standsIn }: { phrase: PhraseShown; card: ShownPattern | null; standsIn: boolean }): JSX.Element {
  const parts = useMemo(() => (marked && standsIn ? partsOfPhrase(marked.words.filter(({ own }) => own), lang) : []), [marked, lang, standsIn]);
  if (card) return <PatternCard name={card.name} pieces={card.pieces} definition={card.definition} lang={lang} level={card.level} nameId={POPUP_NAME_ID} />;
  const level = row?.level ?? null;
  if (marked && standsIn) return <WordsWithDefinitions id={POPUP_NAME_ID} name={textOf(marked.line)} parts={parts} level={level} lang={lang} />;
  if (marked) return <PhraseLine id={POPUP_NAME_ID} pieces={marked.line} level={level} lang={lang} />;
  return (
    <span id={POPUP_NAME_ID} class="word-panel-low-word book-lang" lang={lang} dir="auto">
      {text}
    </span>
  );
}

const Definition = ({ text }: { text: string }): JSX.Element => (
  <span class="word-panel-low-gloss word-panel-low-definition" dir="auto">
    {text}
  </span>
);

const PatternName = ({ name, definition, lang }: { name: string; definition: string; lang: string }): JSX.Element => (
  <span class="own-panel-pattern">
    <span class="book-lang" lang={lang}>
      {name}
    </span>
    {definition && <span class="own-panel-gloss"> {definition}</span>}
  </span>
);

const Waits = (): JSX.Element => <p class="own-panel-nothing"><WaitWords>Translating…</WaitWords></p>;

interface InEnglishProps {
  definition: ShownDefinition | null;
  lang: string;
  onResize(): void;
}

/** The sentence with the words the phrase turned into in bold, where this device translates without asking; else the way to get it. */
function Sentence({ sentence, marked, definition, lang, onResize }: InEnglishProps & { sentence: string; marked: MarkedPhrase | null }): JSX.Element {
  const [asked, setAsked] = useState(0);
  const support = useTranslationSupport(lang, asked);
  const sentences = useMemo(() => (marked ? [marked.sentence] : NO_SENTENCES), [marked]);
  const { all, working } = useInEnglish(sentences, definition, lang, support === 'ready');
  const english = all[0];
  if (marked && (support === null || working)) return <Waits />;
  if (marked && english) return <SentenceInEnglish english={english} at={placeIn(marked)} />;
  return <PhraseTranslation text={sentence} noun="sentence" language={lang} compact onResize={onResize} onTranslated={() => setAsked(asked + 1)} />;
}

const NO_SENTENCES: readonly Example[] = [];

function Examples({ examples, definition, level, lang, onResize }: InEnglishProps & { examples: readonly Example[] | null; level: Level | null }): JSX.Element {
  const support = useTranslationSupport(lang, 0);
  const { all, working } = useInEnglish(examples ?? NO_SENTENCES, definition, lang, support === 'ready');
  if (examples === null || support === null || working) return <Waits />;
  return <MoreExamples examples={examples} english={all} level={level} lang={lang} onResize={onResize} />;
}
