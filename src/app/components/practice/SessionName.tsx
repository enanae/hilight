/**
 * A targeted session's name or sentence (stories TP5, TP6), drawn: the level's name in that level's highlight, as the
 * mockups set "Most frequent [Learning] words", and a list's name as the reader typed it.
 */
import type { JSX } from 'preact';
import type { LevelConfig } from '../../../levels/config';
import type { NamePiece } from '../../../practice/session-words';
import { wordList } from '../../../vocab/word-lists';
import { LevelMark, levelName } from '../LevelMark';

export function SessionName({ pieces, config, lang }: { pieces: readonly NamePiece[]; config: LevelConfig; lang: string }): JSX.Element {
  return (
    <>
      {pieces.map((piece, i) =>
        typeof piece === 'string' ? (
          piece
        ) : 'level' in piece ? (
          <LevelMark key={i} level={piece.level} class="practice-session-level">
            {levelName(config, piece.level)}
          </LevelMark>
        ) : (
          <span key={i} class="practice-session-list">
            {wordList(lang, piece.list)?.name ?? ''}
          </span>
        ),
      )}
    </>
  );
}
