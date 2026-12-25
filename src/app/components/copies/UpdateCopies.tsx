/** The copies of the reader's words kept before each update (docs/keeping-words-safe.md, threat 4). */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { addToGroup } from '../../../groups';
import { isStoredLevel, type WordLevel } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { rowsWordCount } from '../../../vocab/word-count';
import { openCopyFile } from '../../copies';
import { dayAndTime } from '../../day-text';
import { formatCount } from '../../format';
import { LANGUAGES } from '../../state';
import { listUpdateCopies, updateCopies, type UpdateCopy } from '../../update-copy';
import { whileWorking } from '../../while-working';
import { BookSection } from '../settings/parts';

/** The copies HiLight kept just before each of its last updates, each restored as a backup is; nothing until one is kept. */
export function UpdateCopiesSection(): JSX.Element | null {
  const list = updateCopies.value;
  // Words are counted under their dictionary form, which needs each language's words read first (N-home-01).
  const [, setLoaded] = useState(0);
  useEffect(() => {
    void listUpdateCopies();
  }, []);
  useEffect(() => {
    let live = true;
    const languages = new Set(list.flatMap((copy) => [...copyRowsByLanguage(copy.backup.words).keys()]));
    void Promise.all([...languages].map((language) => vocabulary.load(language))).then(() => live && setLoaded((n) => n + 1));
    return () => {
      live = false;
    };
  }, [list]);
  if (list.length === 0) return null;
  const restore = (copy: UpdateCopy): Promise<boolean> => {
    const name = `HiLight words, before the update of ${dayAndTime(copy.saved)}.json`;
    return openCopyFile(new File([JSON.stringify(copy.backup)], name, { type: 'application/json' }), undefined, { replaceFirst: true });
  };
  return (
    <BookSection title="Before each update">
      <p class="try-hint">Your words as they were just before each of the last updates of HiLight.</p>
      <ul class="copies-changes copies-before-updates">
        {list.map((copy) => (
          <li key={copy.saved} class="copies-change">
            <div class="copies-change-line">
              <span class="copies-change-text">
                {dayAndTime(copy.saved)}
                <span class="try-hint">{wordsText(copyWordCount(copy.backup.words))}</span>
              </span>
              <span class="copies-change-buttons">
                <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(() => restore(copy))}>
                  Restore
                </button>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </BookSection>
  );
}

const wordsText = (n: number): string => `${formatCount(n)} ${n === 1 ? 'word' : 'words'}`;

/** A copy's stored rows by language, those in the app's languages with a level only. */
function copyRowsByLanguage(rows: readonly unknown[]): Map<string, WordLevel[]> {
  const codes = new Set<string>(LANGUAGES.map(({ code }) => code));
  const byLanguage = new Map<string, WordLevel[]>();
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue;
    const { language, word, level } = row as Record<string, unknown>;
    if (typeof language !== 'string' || !codes.has(language) || typeof word !== 'string' || !isStoredLevel(level)) continue;
    addToGroup(byLanguage, language, { word, level });
  }
  return byLanguage;
}

/**
 * The words in a copy kept before an update, counted as Vocabulary and the restore preview's "Words in it" count them
 * (N-home-01, docs/numbers.md): each word once per language, forms, names and rows at level 0 left out.
 */
export function copyWordCount(rows: readonly unknown[]): number {
  let total = 0;
  for (const [language, languageRows] of copyRowsByLanguage(rows)) total += rowsWordCount(language, languageRows);
  return total;
}
