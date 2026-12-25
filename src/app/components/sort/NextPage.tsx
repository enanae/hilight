/**
 * The start of the reader's next page (story SF2), at the end of a round of "Before you read": about two paragraphs in
 * the book's face and the reader's colours, each word still unknown wearing its mark as on the page, so that the reader
 * can see when the page looks like their own. It follows the book's direction (SF7). A line under it says how many of
 * its words are still unmarked, in the chapter end's words, so that the reader can tell when it is enough (study E1),
 * and how many were before the round, so that the reader sees what the round did (Ane, 8 Dec).
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { displayLevel } from '../../../levels/config';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader } from '../../book-reader';
import { nextPageBlocks, type PageSegment } from '../../sort';
import { levels, vocabularyVersion } from '../../state';
import { PanelWord } from '../vocab/PanelWord';
import { UNKNOWN } from '../../../types';
import { formatCount } from '../../format';
import { isNotForMe } from '../../../vocab/not-for-me';
import { isNameKey } from '../../corrections';

export function NextPage({ lang, wasUnknown }: { lang: string; wasUnknown?: (word: string) => boolean }): JSX.Element | null {
  void vocabularyVersion.value;
  // Read from the page once, when the round ends: the page under Sort does not move meanwhile.
  const [blocks, setBlocks] = useState<PageSegment[][] | null>(null);
  useEffect(() => {
    let live = true;
    void nextPageBlocks().then((found) => live && setBlocks(found));
    return () => {
      live = false;
    };
  }, []);
  if (!blocks || blocks.length === 0) return null;
  const config = levels.value;
  const vertical = reader.vertical.value;
  return (
    <>
      <p class="sort-label sort-next-label">Your next page</p>
      <div class={`sort-next-page book-lang${vertical ? ' sort-next-vertical' : ''}`} lang={lang} dir={reader.rtl.value ? 'rtl' : 'ltr'}>
      {blocks.map((block, i) => (
        <p key={i}>
          {/* Every word wears its level, as on the page (a Learning word too, not only the unknown ones). */}
          {block.map((piece, j) =>
            piece.word === undefined ? (
              piece.text
            ) : (
              // Held or clicked, a word here takes a level as it does on the page (design rule 1, snag audit RC3).
              <PanelWord key={j} word={piece.word} level={displayLevel(config, vocabulary.level(lang, piece.word))} lang={lang}>
                {piece.text}
              </PanelWord>
            ),
          )}
        </p>
      ))}
      </div>
      <p class="sort-next-left">{unmarkedLine(blocks, lang, wasUnknown)}</p>
    </>
  );
}

/** At most this many unmarked words on the next page are few enough to meet in the story. */
const FEW_LEFT = 5;

/**
 * "12 words in these lines are still unknown, down from 30 before this round.": the preview's lines, not the whole
 * screen (Priya, SF8b), names and Not for me left out as on the page; or that every one has a level. `wasUnknown`
 * says which words this round took from Unknown; without it, or when the round changed none here, only today's count.
 */
export function unmarkedLine(blocks: readonly PageSegment[][], lang: string, wasUnknown?: (word: string) => boolean): string {
  const config = levels.value;
  const words = new Set(blocks.flat().flatMap((piece) => (piece.word !== undefined ? [piece.word] : [])));
  const unknownNow = (word: string) => displayLevel(config, vocabulary.level(lang, word)) === UNKNOWN && !isNameKey(lang, word) && !isNotForMe(lang, word);
  const left = [...words].filter(unknownNow).length;
  const before = left + (wasUnknown ? [...words].filter((word) => !unknownNow(word) && wasUnknown(word)).length : 0);
  const down = before > left ? `, down from ${formatCount(before)} before this round` : '';
  if (left === 0) return before > 0 ? `Every word in these lines has a level now. ${formatCount(before)} had none before this round.` : 'Every word in these lines has a level now.';
  const line = left === 1 ? `1 word in these lines is still unknown${down}.` : `${formatCount(left)} words in these lines are still unknown${down}.`;
  // Few enough left: said once it is so, as the readers asked (Priya, study E1); not as an order to stop.
  return left <= FEW_LEFT ? `${line} That is few enough to learn as you read.` : line;
}
