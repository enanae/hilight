/**
 * The start of the reader's next page (story SF2), at the end of a round of "Before you read": about two paragraphs in
 * the book's face and the reader's colours, each word still unknown wearing its mark as on the page, so that the reader
 * can see when the page looks like their own. It follows the book's direction (SF7).
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { UNKNOWN } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader } from '../../actions';
import { nextPageBlocks } from '../../sort';
import { vocabularyVersion } from '../../state';
import { LevelMark } from '../LevelMark';

export function NextPage({ lang }: { lang: string }): JSX.Element | null {
  void vocabularyVersion.value;
  // Read from the page once, when the round ends: the page under Sort does not move meanwhile.
  const [blocks] = useState(nextPageBlocks);
  if (blocks.length === 0) return null;
  const vertical = reader.vertical.value;
  return (
    <div class={`sort-next-page book-lang${vertical ? ' sort-next-vertical' : ''}`} lang={lang} dir={reader.rtl.value ? 'rtl' : 'ltr'}>
      {blocks.map((block, i) => (
        <p key={i}>
          {block.map((piece, j) =>
            piece.word !== undefined && vocabulary.level(lang, piece.word) === UNKNOWN ? (
              <LevelMark key={j} level={UNKNOWN}>
                {piece.text}
              </LevelMark>
            ) : (
              piece.text
            ),
          )}
        </p>
      ))}
    </div>
  );
}
