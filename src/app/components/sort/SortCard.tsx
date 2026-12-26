/**
 * A Not sure card (story SP6), as study B1 draws it: the word, how often it was met and the strip of where, its
 * sentence. The definition sits right under the word, as on the Vocabulary word page and in the word panel, and the
 * sentence's translation under the sentence, smaller and muted, so the word's own definition is the one the eye finds
 * first (Ane, 8 Dec). Each is covered in its place until the reader uncovers it. The level band is below, as on the
 * reading page, with A name and Not for me under it; "How well do you know it?" over the band says why the round's
 * answers became levels (study N1). A choice is saved at once and the next card comes at once; Undo goes back one card, and from
 * the first card back to the check.
 */
import { ACTION_KEYS, dataKey, keyLabel } from '../../action-keys';
import { hasMeanings } from '../../../dictionary/meanings';
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { PhraseTranslation } from '../PhraseTranslation';
import { lookupWord } from '../../../dictionary/lookup';
import { withCompoundEntry } from '../../../dictionary/compound-entry';
import type { LookupResult } from '../../../types';
import { shownWord, unsure, type Outcome, type Sort, type SortItem } from '../../../pile/pile';
import { CardDefinitions, CardPlaceholder } from '../practice/card-parts';
import { standsFor } from '../../../vocab/stands-for';
import { entryShowing } from '../../shown-definition';
import { useWordTypes } from '../../../dictionary/word-types';
import { splitAtWord, useSentenceTranslations, withExpressionFirst, wordFromSentence, type WordInSentence } from '../../sentence-help';
import { expressionInSentence } from '../../../phrases/expressions';
import { useExpressionForSentence } from '../../expression-meaning';
import { entryWithPronominal, knownPronominal, usePronominalLookup } from '../../pronominal-senses';
import type { SentenceTranslations } from '../../../dictionary/sense-fit';
import { FromSentence } from '../FromSentence';
import { LevelBand } from '../word-panel/LevelBand';
import { useSteadyHeight } from './use-steady-height';
import { CardSentence, Key, OutsideRow, outcomeName, TopLine, WordHead } from './sort-parts';
import { useArrivesAfterWait } from '../../use-arrives-after-wait';
import { shownSentence } from './SortBar';
import { NO_DEFINITION } from '../word-panel/LookupFailed';

interface Props {
  sort: Sort;
  onChoose(outcome: Outcome): void;
  onUndo(): void;
}

export function SortCard({ sort, onChoose, onUndo }: Props): JSX.Element {
  const cards = unsure(sort);
  const item = cards[sort.card]!;
  const previous = sort.card > 0 ? cards[sort.card - 1]! : null;
  const last = previous ? `${shownWord(previous)}: ${outcomeName(sort.cards[sort.card - 1]!)}` : null;
  const body = useRef<HTMLDivElement>(null);
  useSteadyHeight(body, 'cards', sort.card);
  // The word whose answers are uncovered: each card starts covered.
  const [shownFor, setShownFor] = useState<string | null>(null);
  const shown = shownFor === item.word;
  return (
    <>
      <div ref={body} class="sort-body sort-cards">
        <TopLine label="Not sure" count={cards.length} done={sort.card} last={last} onUndo={onUndo} />
        <CardFace key={item.word} item={item} lang={sort.language} shown={shown} />
      </div>
      <div class="sort-band">
        {/* In the band, not under the covers: a long sentence (Korean, at a large text size) pushed it under the band's
            fade, half hidden (Ane, 14 Dec 2026). Here it is always whole and in the thumb's reach; once pressed it goes,
            and the band's level row stays where it was, as the band is pinned at the bottom. */}
        {!shown && (
          <div class="sort-show">
            <button type="button" class="btn-secondary" data-key={dataKey('show')} aria-keyshortcuts={ACTION_KEYS.show} onClick={() => setShownFor(item.word)}>
              Show the definition
              <Key>{keyLabel('show')}</Key>
            </button>
          </div>
        )}
        {/* The round asked Know it or Not sure; here the reader's own levels answer a question (study N1). */}
        <p class="sort-band-question">How well do you know it?</p>
        <LevelBand current={null} label={`Level of ${item.word}`} keys onChoose={(level) => onChoose({ level })} />
        <OutsideRow current={null} onChoose={onChoose} keys />
      </div>
    </>
  );
}

/**
 * The word and its sentence. The definition under the word and the translation under the sentence are covered, each in
 * its own place, and one button in the band below uncovers both (Ane, 8 Dec): the covers show where the answers will be, so
 * the eye knows where to look, and guessing first stays a choice (D3).
 */
function CardFace({ item, lang, shown }: { item: SortItem; lang: string; shown: boolean }): JSX.Element {
  // The word's class in the sentence and the sentence's translation pick the sense that fits it; the translation stands
  // in when the dictionary has nothing.
  // The sentence at the place picked on the bar, when one is (R21 C): its translation follows it.
  const sentence = shownSentence(item);
  const around = sentence ? splitAtWord(sentence, lang, (key) => standsFor(key, item.word, lang)) : null;
  const translations = useSentenceTranslations(around, lang);
  return (
    <>
      <WordHead item={item} lang={lang} live>
        {shown ? <Definition word={item.word} heading={shownWord(item)} lang={lang} translations={translations} around={around} /> : <Cover kind="definition" />}
      </WordHead>
      <CardSentence item={item} lang={lang} />
      {sentence &&
        (shown ? (
          <div class="sort-translation">
            <PhraseTranslation text={sentence} noun="sentence" language={lang} onResize={() => {}} compact />
          </div>
        ) : (
          <Cover kind="translation" />
        ))}
    </>
  );
}

/** A covered answer: a striped block about the size of what it hides, in its place. The button under them uncovers it. */
function Cover({ kind }: { kind: 'definition' | 'translation' }): JSX.Element {
  return <div class={`sort-cover sort-cover-${kind}`} aria-hidden="true" />;
}

/**
 * The definition, shown only when asked for (D3): looking at it is a choice, not given away. It sits under the word,
 * where the Vocabulary word page and the word panel put a definition.
 */
function Definition(props: { word: string; heading: string; lang: string; translations: SentenceTranslations | null; around: WordInSentence | null }): JSX.Element {
  const { word, heading, lang, translations, around } = props;
  const [result, setResult] = useState<LookupResult | null>(null);
  const found = result?.ok ? result.entry : null;
  const types = useWordTypes(lang);
  usePronominalLookup(around, lang, found);
  // Inside a fixed expression the word means the expression's meaning there, first ("lette etter mat": lete etter).
  const expression = useExpressionForSentence(around ? expressionInSentence(around.sentence, around.word, lang, (key) => standsFor(key, word, lang)) : null, around?.sentence ?? null, lang);
  // Definitions the reader saw being waited for fade in where the grey bars stood (motion round 8, 3C).
  const arrived = useArrivesAfterWait(result === null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setResult(null);
    void lookupWord(lang, word).then((found) => live && setResult(withCompoundEntry(word, found)));
    return () => {
      live = false;
    };
  }, [word, lang, tries]);
  return (
    <div class={`sort-definition${arrived ? ' hl-arrived' : ''}`} aria-live="polite">
      {result === null ? (
        <CardPlaceholder />
      ) : result.ok && hasMeanings(result.entry) ? (
        <CardDefinitions
          lang={lang}
          entry={expression ? withExpressionFirst(result.entry, expression) : entryShowing(entryWithPronominal(result.entry, knownPronominal(around, lang, result.entry), translations), { language: lang, word, around, translations }, types)}
          hide={[]}
          heading={heading}
        />
      ) : result.ok || result.reason === 'not-found' || wordFromSentence(translations) ? (
        <NotFound fromSentence={wordFromSentence(translations)} />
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

/** No dictionary entry: the word read off its sentence's translation when this device made one, else saying so. */
function NotFound({ fromSentence }: { fromSentence: string | null }): JSX.Element {
  return fromSentence ? (
    <p class="practice-def-main">
      <FromSentence text={fromSentence} />
    </p>
  ) : (
    <p class="sort-note">{NO_DEFINITION}</p>
  );
}
