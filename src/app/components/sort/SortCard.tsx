/**
 * The card of the word being sorted: the word, how many times it comes again in the book, one of its sentences and a
 * button for another (number 23 of the design session on the line with black marks, Ane, 28 Dec 2026). The definition
 * comes beside the word when the reader asks for it, and the translation under the sentence, smaller and muted, so that
 * the word's own definition is the one the eye finds first (Ane, 8 Dec). While the card is dragged it tilts, and the
 * level it is heading for shows on its corner, so that it needs no instruction.
 */
import type { ComponentChildren, JSX, RefObject } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { hasMeanings } from '../../../dictionary/meanings';
import { shownWord, timesAhead, type SortItem } from '../../../pile/pile';
import { KNOWN, UNKNOWN } from '../../../types';
import { standsFor } from '../../../vocab/stands-for';
import { splitAtWord, useSentenceTranslations, wordFromSentence } from '../../sentence-help';
import { levels } from '../../state';
import { useArrivesAfterWait } from '../../use-arrives-after-wait';
import { useMakesRoom } from '../../use-makes-room';
import { scrollWithin } from '../../scroll-within';
import { FromSentence } from '../FromSentence';
import { Icon } from '../Icon';
import { levelName } from '../LevelMark';
import { PhraseTranslation } from '../PhraseTranslation';
import { downloadUnasked } from '../../translation-invite';
import { CardDefinitions, CardPlaceholder } from '../practice/card-parts';
import { useMoreBelow } from '../word-panel/use-more-below';
import { NO_DEFINITION } from '../word-panel/LookupFailed';
import { useCardDefinition } from './card-definition';
import { CardSentence } from './sort-parts';

interface Props {
  item: SortItem;
  lang: string;
  cardRef: RefObject<HTMLDivElement | null>;
  /** The reader asked for the definition. */
  shown: boolean;
  /** The button that shows the definition, where it stands beside the word: the definition takes its place. */
  showButton: JSX.Element | null;
  /** Brought back by Undo: it fades in where it was (motion round 7, 3C). */
  cameBack: boolean;
}

export function SortCard({ item, lang, cardRef, shown, showButton, cameBack }: Props): JSX.Element {
  const sentences = [item.sentence, ...item.moreSentences];
  const [turn, setTurn] = useState(0);
  const sentence = sentences[turn % sentences.length]!;
  const text = useRef<HTMLDivElement>(null);
  useMoreBelow(text, useMakesRoom(text, '.sort-card-head'));
  return (
    <div ref={cardRef} class={cameBack ? 'sort-card came-back' : 'sort-card'}>
      <span class="sort-swipe-label sort-swipe-yes" aria-hidden="true">
        {levelName(levels.value, KNOWN)}
        <Icon name="chevron-right" size={16} />
      </span>
      <span class="sort-swipe-label sort-swipe-no" aria-hidden="true">
        <Icon name="chevron-left" size={16} />
        {levelName(levels.value, UNKNOWN)}
      </span>
      <div ref={text} class="sort-card-text">
        <CardText item={item} sentence={sentence} lang={lang}>
          {shown ? <SortDefinition item={item} sentence={sentence} lang={lang} /> : showButton}
        </CardText>
        {shown && sentence && <SortTranslation key={sentence} sentence={sentence} lang={lang} />}
      </div>
      {sentences.length > 1 && (
        <button type="button" class="btn-secondary btn-small sort-another" onClick={() => setTurn(turn + 1)}>
          Another sentence
        </button>
      )}
    </div>
  );
}

/** The next word's card, under the one being sorted: its text is there from the start of a swipe, as it will be when its turn comes. */
export function NextCard({ item, lang }: { item: SortItem; lang: string }): JSX.Element {
  return (
    <div class="sort-card under" aria-hidden="true">
      <div class="sort-card-text">
        <CardText item={item} sentence={item.sentence} lang={lang} />
      </div>
      {item.moreSentences.length > 0 && <span class="btn-secondary btn-small sort-another">Another sentence</span>}
    </div>
  );
}

/** The word, with what stands beside it, how many times it comes again, and its sentence. */
function CardText({ item, sentence, lang, children }: { item: SortItem; sentence: string | null; lang: string; children?: ComponentChildren }): JSX.Element {
  return (
    <>
      <div class="sort-card-head">
        <div class="sort-word book-lang" lang={lang}>
          {shownWord(item)}
        </div>
        {children}
      </div>
      {sentence && <p class="sort-times-ahead">{timesAhead(item.ahead)}</p>}
      <CardSentence item={item} sentence={sentence} lang={lang} />
    </>
  );
}

/** The translation of the sentence on the card. */
function SortTranslation({ sentence, lang }: { sentence: string; lang: string }): JSX.Element {
  const [needsDownload] = useState(() => downloadUnasked(lang));
  const place = useRef<HTMLDivElement>(null);
  // The question about the download comes with its buttons in sight, however long the definition over it is.
  const showQuestion = () => {
    const text = place.current?.closest<HTMLElement>('.sort-card-text');
    if (text && place.current!.querySelector('[data-sheet-whole]')) scrollWithin(text, place.current!);
  };
  return (
    <div ref={place} class="sort-translation">
      <PhraseTranslation text={sentence} noun="sentence" language={lang} onResize={showQuestion} compact needsDownload={needsDownload} />
    </div>
  );
}

/**
 * The definition. The word's class in the sentence and the sentence's translation pick the one that fits; the
 * translation stands in when the dictionary has nothing.
 */
function SortDefinition({ item, sentence, lang }: { item: SortItem; sentence: string | null; lang: string }): JSX.Element {
  const around = sentence ? splitAtWord(sentence, lang, (key) => standsFor(key, item.word, lang)) : null;
  const translations = useSentenceTranslations(around, lang);
  const [tries, setTries] = useState(0);
  const result = useCardDefinition(item, lang, sentence, tries);
  // Definitions the reader saw being waited for fade in where the grey bars stood (motion round 8, 3C).
  const arrived = useArrivesAfterWait(result === null);
  const fromSentence = wordFromSentence(translations, around?.word);
  return (
    <div class={`sort-definition${arrived ? ' hl-arrived' : ''}`} aria-live="polite">
      {result === null ? (
        <CardPlaceholder lines={1} />
      ) : result.ok && hasMeanings(result.entry) ? (
        <CardDefinitions lang={lang} entry={result.entry} hide={[]} heading={shownWord(item)} />
      ) : fromSentence ? (
        <p class="practice-def-main">
          <FromSentence text={fromSentence} />
        </p>
      ) : result.ok || result.reason === 'not-found' ? (
        <p class="sort-note">{NO_DEFINITION}</p>
      ) : (
        <>
          <p class="sort-note">Could not reach the dictionary.</p>
          <button type="button" class="btn-secondary" onClick={() => setTries(tries + 1)}>
            Try again
          </button>
        </>
      )}
    </div>
  );
}
