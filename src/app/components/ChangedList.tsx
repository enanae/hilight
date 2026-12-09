/**
 * The list of words changed at once (R21 design A, after A2's study): a page turn's marks, Mark the rest, the words read
 * past. It opens low over the page, as the word panel does, from "See 4" on the message line ("homme and 3 more:
 * Known"). Each row is the word, its level before and after as "Aa" samples, and an Undo for that word alone; under
 * them "Undo all 4" and Close. Escape or a press beside it closes it too.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { changedList, levels, showError, type ChangedWords } from '../state';
import { formatCount } from '../format';
import { levelSample } from '../../levels/sample';
import { lastInput } from '../input-modality';
import { Icon } from './Icon';
import { LevelMark, levelName } from './LevelMark';

export function ChangedList(): JSX.Element | null {
  const changed = changedList.value;
  if (!changed) return null;
  return <ListOf key={changed} changed={changed} />;
}

function close(): void {
  changedList.value = null;
}

function ListOf({ changed }: { changed: ChangedWords }): JSX.Element {
  const [undone, setUndone] = useState<ReadonlySet<string>>(new Set());
  const closeButton = useRef<HTMLButtonElement>(null);
  const left = changed.words.filter(({ word }) => !undone.has(word));
  const sample = levelSample(changed.language);

  useEffect(() => {
    if (lastInput() === 'keyboard') closeButton.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const take = (words: readonly string[]) => {
    const next = new Set([...undone, ...words]);
    setUndone(next);
    changed.undo(words).catch((error: unknown) => {
      console.error('[hilight] undo failed:', error);
      showError('Could not undo that action. Please try again.');
    });
    // Nothing left to take back: the list has done its work.
    if (changed.words.every(({ word }) => next.has(word))) close();
  };

  const count = changed.words.length;
  return (
    <>
      <div class="changed-list-dim" aria-hidden="true" onClick={close} />
      <section class="changed-list" role="dialog" aria-modal="false" aria-labelledby="changed-list-title">
        <div class="changed-list-handle" aria-hidden="true" />
        <h2 id="changed-list-title" class="changed-list-title">
          {formatCount(count)} {count === 1 ? 'word' : 'words'} changed
        </h2>
        <ul class="changed-list-rows">
          {changed.words.map(({ word, from, to }) => {
            const back = undone.has(word);
            return (
              <li key={word} class="changed-list-row">
                <span class="changed-list-word book-lang" lang={changed.language}>
                  {word}
                </span>
                <span class="changed-list-levels" aria-label={back ? levelName(levels.value, from) : `${levelName(levels.value, from)} to ${levelName(levels.value, to)}`}>
                  <LevelMark level={from} class="changed-list-sample book-lang" lang={changed.language}>
                    {sample}
                  </LevelMark>
                  {!back && (
                    <>
                      <Icon name="arrow-right" size={16} class="changed-list-arrow" />
                      <LevelMark level={to} class="changed-list-sample book-lang" lang={changed.language}>
                        {sample}
                      </LevelMark>
                    </>
                  )}
                </span>
                {!back && (
                  <button type="button" class="btn btn-secondary btn-small undo-button changed-list-undo" aria-label={`Undo ${word}`} onClick={() => take([word])}>
                    <span class="btn-label">Undo</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <div class="changed-list-last">
          {left.length > 0 && (
            <button type="button" class="btn btn-secondary changed-list-undo-all" onClick={() => take(left.map(({ word }) => word))}>
              Undo all {formatCount(left.length)}
            </button>
          )}
          <button ref={closeButton} type="button" class="btn btn-secondary frame-close changed-list-close" onClick={close}>
            Close
          </button>
        </div>
      </section>
    </>
  );
}
