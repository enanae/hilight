/**
 * A Not sure card (story SP6), as study B1 draws it: the word, how often it was met and the strip of where, its
 * sentence, and the definition with the sentence's translation behind a button. The level band is below, as on the
 * reading page, with A name and Not for me under it; "How well do you know it?" over the band says why the round's
 * answers became levels (study N1). A choice is saved at once and the next card comes at once; Undo goes back one card, and from
 * the first card back to the check.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { PhraseTranslation } from '../PhraseTranslation';
import { lookupWord } from '../../../dictionary/lookup';
import type { LookupResult } from '../../../types';
import { shownWord, unsure, type Outcome, type Sort } from '../../../pile/pile';
import { CardDefinitions, CardPlaceholder } from '../practice/card-parts';
import { LevelBand } from '../word-panel/LevelBand';
import { useSteadyHeight } from './use-steady-height';
import { CardSentence, Key, OutsideRow, outcomeName, TopLine, WordHead } from './sort-parts';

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
  return (
    <>
      <div ref={body} class="sort-body sort-cards">
        <TopLine label="Not sure" count={cards.length} done={sort.card} last={last} onUndo={onUndo} />
        <WordHead item={item} />
        <CardSentence item={item} lang={sort.language} />
        <Definition key={item.word} word={item.word} heading={shownWord(item)} sentence={item.sentence} lang={sort.language} />
      </div>
      <div class="sort-band">
        {/* The round asked Know it or Not sure; here the reader's own levels answer a question (study N1). */}
        <p class="sort-band-question">How well do you know it?</p>
        <LevelBand current={null} label={`Level of ${item.word}`} keys onChoose={(level) => onChoose({ level })} />
        <OutsideRow current={null} onChoose={onChoose} keys />
      </div>
    </>
  );
}

/**
 * The definition, shown only when asked for (D3): looking at it is a choice, not given away. The sentence's translation
 * comes with it, first (Ane, 8 Dec: a button of its own under the sentence would be mistaken for this one).
 */
function Definition({ word, heading, sentence, lang }: { word: string; heading: string; sentence: string | null; lang: string }): JSX.Element {
  const [asked, setAsked] = useState(false);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!asked) return;
    let live = true;
    setResult(null);
    void lookupWord(lang, word).then((found) => live && setResult(found));
    return () => {
      live = false;
    };
  }, [asked, word, lang, tries]);
  if (!asked) {
    return (
      <div class="sort-definition">
        <button type="button" class="btn-secondary" data-key="Space" aria-keyshortcuts="Space" onClick={() => setAsked(true)}>
          Show the definition
          <Key>Space</Key>
        </button>
      </div>
    );
  }
  return (
    <>
      {sentence && (
        <div class="sort-translation">
          <PhraseTranslation text={sentence} noun="sentence" language={lang} onResize={() => {}} compact />
        </div>
      )}
      <div class="sort-definition" aria-live="polite">
        {result === null ? (
          <CardPlaceholder />
        ) : result.ok ? (
          <CardDefinitions lang={lang} entry={result.entry} hide={[]} heading={heading} />
        ) : result.reason === 'not-found' ? (
          <p class="sort-note">No definition found.</p>
        ) : (
          <>
            <p class="sort-note">Could not reach the dictionary.</p>
            <button type="button" class="btn-secondary" onClick={() => setTries(tries + 1)}>
              Try again
            </button>
          </>
        )}
      </div>
    </>
  );
}
