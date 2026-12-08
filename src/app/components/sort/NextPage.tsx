/**
 * The start of the reader's next page (story SF2), at the end of a round of "Before you read": about two paragraphs in
 * the book's face and the reader's colours, each word still unknown wearing its mark as on the page, so that the reader
 * can see when the page looks like their own. It follows the book's direction (SF7). A line under it says how many of
 * its words are still unmarked, in the chapter end's words, so that the reader can tell when it is enough (study E1).
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { displayLevel } from '../../../levels/config';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader } from '../../actions';
import { nextPageBlocks, type PageSegment } from '../../sort';
import { levels, vocabularyVersion } from '../../state';
import { PanelWord } from '../vocab/PanelWord';
import { UNKNOWN } from '../../../types';
import { formatCount } from '../../format';
import { isNotForMe } from '../../../vocab/not-for-me';
import { isNameKey } from '../../corrections';

export function NextPage({ lang }: { lang: string }): JSX.Element | null {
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
      <p class="sort-next-left">{unmarkedLine(blocks, lang)}</p>
    </>
  );
}

/** At most this many unmarked words on the next page are few enough to meet in the story. */
const FEW_LEFT = 5;

/**
 * "12 words in these lines are still unknown.": the preview's lines, not the whole screen (Priya, SF8b), names and
 * Not for me left out as on the page; or that every one has a level.
 */
export function unmarkedLine(blocks: readonly PageSegment[][], lang: string): string {
  const config = levels.value;
  const left = new Set(blocks.flat().flatMap((piece) => (piece.word !== undefined && displayLevel(config, vocabulary.level(lang, piece.word)) === UNKNOWN && !isNameKey(lang, piece.word) && !isNotForMe(lang, piece.word) ? [piece.word] : [])));
  if (left.size === 0) return 'Every word in these lines has a level now.';
  const line = left.size === 1 ? '1 word in these lines is still unknown.' : `${formatCount(left.size)} words in these lines are still unknown.`;
  // Few enough left: said once it is so, as the readers asked (Priya, study E1); not as an order to stop.
  return left.size <= FEW_LEFT ? `${line} That is few enough to learn as you read.` : line;
}
