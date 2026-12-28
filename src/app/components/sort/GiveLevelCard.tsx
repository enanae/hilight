/**
 * Give levels (stories QM5, QM6, study 3A): one word a tap marked at a time. "1 of 5", the sentence it was tapped in
 * with the word wearing its level, the word and its short definition; at the bottom, in the thumb's reach, the same
 * level row as the word panel (LevelBand: one cell per level, its name under the row) and the word panel's own Next
 * word under it, where it stands in the panel (Ane, 10 Dec: it was a "Not now" button). The frame's one Close is below
 * (round E); this screen kept an old grid of named cells and a Close of its own until Ane found it (6 Dec). A level is
 * saved and the next word comes at once; Next word leaves the word as it is, still waiting. The cells keep their place
 * from word to word.
 * Keys: 1 2 3… the levels, N Next word (Esc closes, as everywhere in Sort).
 */
import { dataKey } from '../../action-keys';
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import type { Level } from '../../../types';
import { shownWord, unsure, type Sort } from '../../../pile/pile';
import { vocabulary } from '../../../vocab/vocabulary';
import { LevelBand } from '../word-panel/LevelBand';
import { NextWordButton } from '../word-panel/PanelControls';
import { asSheet } from '../popup-place';
import { DefinitionText } from '../BookPieces';
import { reader } from '../../book-reader';
import { cardLookup } from '../../sort-lookup';
import { shortGloss, useLookup } from '../vocab/meaning';
import { useWordTypes } from '../../../dictionary/word-types';
import { useSteadyHeight } from './use-steady-height';
import { CardSentence } from './sort-parts';
import { NO_DEFINITION } from '../word-panel/LookupFailed';

interface Props {
  sort: Sort;
  onLevel(level: Level): void;
  /** Next word: this word is left as it is, still waiting. */
  onNext(): void;
}

export function GiveLevelCard({ sort, onLevel, onNext }: Props): JSX.Element {
  const cards = unsure(sort);
  const item = cards[sort.card]!;
  const body = useRef<HTMLDivElement>(null);
  useSteadyHeight(body, 'give', sort.card);
  return (
    <>
      <div ref={body} class="sort-body give-card">
        <p class="give-count">
          {sort.card + 1} of {cards.length}
        </p>
        <CardSentence item={item} lang={sort.language} />
        <p class="give-word">
          <b class="book-lang" lang={sort.language}>
            {shownWord(item)}
          </b>
          <Gloss key={item.word} word={cardLookup(sort.language, item).word} lang={sort.language} />
        </p>
      </div>
      <div class="give-band give-levels">
        <LevelBand current={vocabulary.level(sort.language, item.word)} label={`Level of ${item.word}`} onChoose={onLevel} />
        {/* The word panel's row, without ‹ and Ignore: Next word in the same place and the same look. */}
        <div class={`hl-popup-moves panel-nav panel-nav-words give-next${asSheet() ? ' panel-nav-sheet' : ''}`} role="group" aria-label="Step through words">
          <NextWordButton onNext={onNext} keys={!asSheet()} rtl={reader.rtl?.value === true} dataKey={dataKey('next')} />
        </div>
      </div>
    </>
  );
}

/** The word's short definition, once the dictionary answers. */
function Gloss({ word, lang }: { word: string; lang: string }): JSX.Element {
  const result = useLookup(lang, word, 0);
  const types = useWordTypes(lang);
  const text = result === null ? '' : result.ok ? shortGloss(result.entry, { language: lang, word }, types) : NO_DEFINITION;
  return (
    <span class="give-gloss">
      <DefinitionText text={text} word={word} lang={lang} />
    </span>
  );
}
