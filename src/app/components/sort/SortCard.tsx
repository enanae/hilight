/**
 * The card of the word being sorted, only as tall as what it holds: the word, the bar of where it is met, and its
 * sentence. When the reader asks for the definition it takes the bar's place, right under the word as on the Vocabulary
 * word page and in the word panel, and the sentence's translation comes under the sentence, smaller and muted, so that
 * the word's own definition is the one the eye finds first (Ane, 8 Dec). While the card is dragged it tilts, and the
 * level it is heading for shows on its corner, so that it needs no instruction.
 */
import type { JSX, RefObject } from 'preact';
import { useState } from 'preact/hooks';
import { hasMeanings } from '../../../dictionary/meanings';
import { shownWord, type SortItem } from '../../../pile/pile';
import { KNOWN, UNKNOWN } from '../../../types';
import { standsFor } from '../../../vocab/stands-for';
import { splitAtWord, useSentenceTranslations, wordFromSentence } from '../../sentence-help';
import { levels } from '../../state';
import { useArrivesAfterWait } from '../../use-arrives-after-wait';
import { FromSentence } from '../FromSentence';
import { Icon } from '../Icon';
import { levelName } from '../LevelMark';
import { PhraseTranslation } from '../PhraseTranslation';
import { downloadUnasked } from '../../translation-invite';
import { CardDefinitions, CardPlaceholder } from '../practice/card-parts';
import { NO_DEFINITION } from '../word-panel/LookupFailed';
import { useCardDefinition } from './card-definition';
import { SortBar, shownSentence, useOwnSentenceAfter } from './SortBar';
import { CardSentence } from './sort-parts';

interface Props {
  item: SortItem;
  lang: string;
  cardRef: RefObject<HTMLDivElement | null>;
  /** The reader asked for the definition. */
  shown: boolean;
  /** Brought back by Undo: it fades in where it was (motion round 7, 3C). */
  cameBack: boolean;
}

export function SortCard({ item, lang, cardRef, shown, cameBack }: Props): JSX.Element {
  useOwnSentenceAfter(item);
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
      <div class="sort-word book-lang" lang={lang}>
        {shownWord(item)}
      </div>
      {shown ? <SortDefinition item={item} lang={lang} /> : item.stretches.some((count) => count > 0) && <SortBar item={item} lang={lang} />}
      <CardSentence item={item} lang={lang} />
      {shown && <SortTranslation item={item} lang={lang} />}
    </div>
  );
}

/** The translation of the sentence on the card. */
export function SortTranslation({ item, lang }: { item: SortItem; lang: string }): JSX.Element | null {
  const sentence = shownSentence(item);
  const [needsDownload] = useState(() => downloadUnasked(lang));
  if (!sentence) return null;
  return (
    <div class="sort-translation">
      <PhraseTranslation text={sentence} noun="sentence" language={lang} onResize={() => {}} compact needsDownload={needsDownload} />
    </div>
  );
}

/**
 * The definition. The word's class in the sentence and the sentence's translation pick the one that fits; the
 * translation stands in when the dictionary has nothing.
 */
export function SortDefinition({ item, lang }: { item: SortItem; lang: string }): JSX.Element {
  const sentence = shownSentence(item);
  const around = sentence ? splitAtWord(sentence, lang, (key) => standsFor(key, item.word, lang)) : null;
  const translations = useSentenceTranslations(around, lang);
  const [tries, setTries] = useState(0);
  const result = useCardDefinition(item, lang, sentence, tries);
  // Definitions the reader saw being waited for fade in where the grey bars stood (motion round 8, 3C).
  const arrived = useArrivesAfterWait(result === null);
  const fromSentence = wordFromSentence(translations);
  return (
    <div class={`sort-definition${arrived ? ' hl-arrived' : ''}`} aria-live="polite">
      {result === null ? (
        <CardPlaceholder />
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
