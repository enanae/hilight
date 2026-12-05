/**
 * The start of the reader's next page (story SF2), at the end of a round of "Before you read": about two paragraphs in
 * the book's face and the reader's colours, each word still unknown wearing its mark as on the page, so that the reader
 * can see when the page looks like their own. It follows the book's direction (SF7).
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { displayLevel } from '../../../levels/config';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader } from '../../actions';
import { nextPageBlocks, type PageSegment } from '../../sort';
import { levels, vocabularyVersion } from '../../state';
import { LevelMark } from '../LevelMark';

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
      <p class="sort-label sort-next-label">Your next page now</p>
      <div class={`sort-next-page book-lang${vertical ? ' sort-next-vertical' : ''}`} lang={lang} dir={reader.rtl.value ? 'rtl' : 'ltr'}>
      {blocks.map((block, i) => (
        <p key={i}>
          {/* Every word wears its level, as on the page (a Learning word too, not only the unknown ones). */}
          {block.map((piece, j) =>
            piece.word === undefined ? (
              piece.text
            ) : (
              <LevelMark key={j} level={displayLevel(config, vocabulary.level(lang, piece.word))}>
                {piece.text}
              </LevelMark>
            ),
          )}
        </p>
      ))}
      </div>
    </>
  );
}
