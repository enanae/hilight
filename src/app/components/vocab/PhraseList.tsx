/** The vocabulary panel's list of saved phrases: the phrase, its translation and its sentence, and the other shapes kept with it; a tap opens its sheet. */
import type { JSX } from 'preact';
import { displayLevel } from '../../../levels/config';
import type { SavedPhrase } from '../../../phrases/store';
import { levels } from '../../state';
import { LevelMark, levelWord } from '../LevelMark';

export function PhraseList({ phrases, language, onOpen }: { phrases: SavedPhrase[]; language: string; onOpen(row: SavedPhrase): void }): JSX.Element {
  const config = levels.value;
  return (
    <ul class="vb-list vb-phrases">
      {phrases.map((row) => (
        <li key={row.id} class="vb-item">
          <button type="button" class="vb-phrase-row" title="Open this phrase" onClick={() => onOpen(row)}>
            <span class="vb-phrase-head">
              <LevelMark level={row.level} class="vb-phrase-text" lang={language}>
                {row.text}
              </LevelMark>
              <span class="vb-badge vb-badge-quiet">{levelWord(config, displayLevel(config, row.level))}</span>
            </span>
            {row.translation && <span class="vb-phrase-translation">{row.translation}</span>}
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
