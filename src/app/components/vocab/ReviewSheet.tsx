/**
 * Review before saving (story VT8): the words chosen, each in its mark, and the level to give them all. No level is
 * picked to begin with, so Save waits for one; "Ignore them instead" ignores them all. A real sheet over the list,
 * so it has a handle; the list behind it is dimmed. After either, an Undo stays at the top of the list.
 */
import type { JSX } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { Level } from '../../../types';
import { writtenWord, type WordGroup } from '../../../vocab/groups';
import { formatCount } from '../../format';
import { LevelMark } from '../LevelMark';
import { FrameHandle } from '../frame/FrameParts';
import { useSheetCloses } from '../use-sheet';
import { LevelRow } from './SheetFrame';
import { ReasonLine } from '../ReasonLine';
import { usePressDrawn } from '../../use-press-drawn';

/** How many of the words are drawn in the press's own frame: more than the sheet shows without scrolling. */
const WORDS_FIRST = 80;

export function ReviewSheet(props: {
  rows: readonly WordGroup[];
  language: string;
  levelOf: (group: WordGroup) => Level;
  onSave(level: Level): void;
  onIgnore(): void;
  onCancel(): void;
}): JSX.Element {
  const { rows, language } = props;
  const [level, setLevel] = useState<Level | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useSheetCloses(sheet, props.onCancel);
  const drawn = usePressDrawn() ? rows : rows.slice(0, WORDS_FIRST);
  const count = `${formatCount(rows.length)} ${rows.length === 1 ? 'word' : 'words'}`;
  return (
    <>
      <div class="vt-review-dim" aria-hidden="true" onClick={props.onCancel} />
      <div ref={sheet} class="vt-review frame-sheet" role="dialog" aria-labelledby="vt-review-title">
        <FrameHandle />
        <div class="frame-head">
          <h3 id="vt-review-title" class="frame-title">
            Review before saving
          </h3>
        </div>
        <div class="frame-body vt-review-body">
          <p class="vt-review-ask">Pick a level for {rows.length === 1 ? 'this word' : `these ${count}`}:</p>
          <p class="vt-review-words book-lang" lang={language}>
            {drawn.map((row) => (
              <LevelMark key={row.key} level={props.levelOf(row)}>
                {writtenWord(row)}
              </LevelMark>
            ))}
          </p>
          <LevelRow label={`Level for ${count}`} level={level} onChoose={setLevel} named />
          <button type="button" class="btn btn-secondary btn-small vt-review-ignore" onClick={props.onIgnore}>
            {rows.length === 1 ? 'Ignore it instead' : 'Ignore them instead'}
          </button>
          <p class="vt-info">You can undo it after saving</p>
          <ReasonLine reason={level === null ? 'Choose a level first' : null} />
        </div>
        <div class="frame-last vt-review-last">
          <button type="button" class="btn btn-secondary" onClick={props.onCancel}>
            Cancel
          </button>
          <button type="button" class="btn btn-primary vt-review-save" disabled={level === null} onClick={() => level !== null && props.onSave(level)}>
            Save
          </button>
        </div>
      </div>
    </>
  );
}
