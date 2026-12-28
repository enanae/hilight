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
import type { SentenceTranslations } from '../../../dictionary/sense-fit';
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
import { CardDefinitions, CardPlaceholder } from '../practice/card-parts';
import { NO_DEFINITION } from '../word-panel/LookupFailed';
import { useCardDefinition } from './card-definition';
import { SortBar, shownSentence } from './SortBar';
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
      {shown ? (
        <Answer item={item} lang={lang} />
      ) : (
        <>
          {item.stretches.some((count) => count > 0) && <SortBar item={item} lang={lang} />}
          <CardSentence item={item} lang={lang} />
        </>
      )}
    </div>
  );
}

/**
 * The definition, the sentence and its translation. The word's class in the sentence and the sentence's translation
 * pick the sense that fits it; the translation stands in when the dictionary has nothing.
 */
function Answer({ item, lang }: { item: SortItem; lang: string }): JSX.Element {
  // The sentence at the place picked on the bar (R21 C) stays when the definition takes the bar's place.
  const [sentence] = useState(() => shownSentence(item));
  const around = sentence ? splitAtWord(sentence, lang, (key) => standsFor(key, item.word, lang)) : null;
  const translations = useSentenceTranslations(around, lang);
  return (
    <>
      <Definition item={item} lang={lang} sentence={sentence} translations={translations} />
      <CardSentence item={{ ...item, sentence, samples: undefined }} lang={lang} />
      {sentence && (
        <div class="sort-translation">
          <PhraseTranslation text={sentence} noun="sentence" language={lang} onResize={() => {}} compact />
        </div>
      )}
    </>
  );
}

function Definition({ item, lang, sentence, translations }: { item: SortItem; lang: string; sentence: string | null; translations: SentenceTranslations | null }): JSX.Element {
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
