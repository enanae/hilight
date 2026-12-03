/** The vocabulary panel's list of saved phrases: the phrase (a small icon when it has a note), its translation, the note, its sentence, and the other shapes kept with it; a tap opens its sheet. */
import type { JSX } from 'preact';
import { displayLevel } from '../../../levels/config';
import type { SavedPhrase } from '../../../phrases/store';
import { levels } from '../../state';
import { Icon } from '../Icon';
import { LevelMark, levelName } from '../LevelMark';

/** `shown`: the phrase pointed at in the book (story W5), marked as the chosen row. */
export function PhraseList({ phrases, language, onOpen, shown = null }: { phrases: SavedPhrase[]; language: string; onOpen(row: SavedPhrase): void; shown?: string | null }): JSX.Element {
  const config = levels.value;
  return (
    <ul class="vb-list vb-phrases">
      {phrases.map((row) => (
        <li key={row.id} class={row.id === shown ? 'vb-item shown' : 'vb-item'} data-id={row.id}>
          <button type="button" class="vb-phrase-row" title="Open this phrase" onClick={() => onOpen(row)}>
            <span class="vb-phrase-head">
              <LevelMark level={row.level} class="vb-phrase-text" lang={language}>
                {row.text}
              </LevelMark>
              {row.note && (
                <span class="vb-note-mark" title="Has a note">
                  <Icon name="note" size={16} />
                  <span class="visually-hidden">Has a note</span>
                </span>
              )}
              <span class="vb-badge vb-badge-quiet">{levelName(config, displayLevel(config, row.level))}</span>
            </span>
            {row.translation && <span class="vb-phrase-translation">{row.translation}</span>}
            {row.note && (
              <span class="vb-note-text" dir="auto">
                {row.note}
              </span>
            )}
            {row.sentence && (
              <span class="vb-phrase-sentence" lang={language} dir="auto">
                {row.sentence}
              </span>
            )}
            {/* Other shapes kept as the same expression (src/phrases/variants.ts). */}
            {row.variants?.map((variant) => (
              <span key={variant.forms.join(' ')} class="vb-phrase-variant">
                Also as{' '}
                <span lang={language} dir="auto">
                  {variant.text}
                </span>
                {variant.sentence && (
                  <span class="vb-phrase-sentence" lang={language} dir="auto">
                    {variant.sentence}
                  </span>
                )}
              </span>
            ))}
          </button>
        </li>
      ))}
    </ul>
  );
}
