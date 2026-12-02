import { Fragment } from 'preact';
import { isDefaultLevels, STYLE_WORDS, readerLevels, type LevelConfig } from '../../levels/config';
import { KNOWN, UNKNOWN, type Level } from '../../types';
import { levels } from '../state';
import { LevelMark, levelWord } from './LevelMark';

/**
 * A line as a book shows it, and what its marks mean: it shows what the app
 * does faster than any text. Two unknown words, one at the reader's first
 * level (being learned), the rest known.
 */
export function ExampleLine() {
  const config = levels.value;
  const middle = readerLevels(config)[0]?.id ?? KNOWN;
  return (
    <figure class="upload-example">
      <p class="upload-example-text" lang="es">
        La mañana era <LevelMark level={UNKNOWN}>gris</LevelMark> y la <ExampleWord level={middle}>calle</ExampleWord> estaba casi{' '}
        <LevelMark level={UNKNOWN}>vacía</LevelMark>.
      </p>
      <figcaption class="upload-example-caption">
        {isDefaultLevels(config) ? (
          <>
            <LevelMark level={UNKNOWN}>Underlined</LevelMark>: unknown · <LevelMark level={1}>Tinted</LevelMark>: learning · Plain: known
          </>
        ) : (
          <Caption config={config} />
        )}
      </figcaption>
    </figure>
  );
}

/** A word of the example in a level's mark; known words are plain text, as before. */
function ExampleWord({ level, children }: { level: Level; children: string }) {
  return level === KNOWN ? <>{children}</> : <LevelMark level={level}>{children}</LevelMark>;
}

/** "Underlined: unknown · Tinted: learning · Plain: known" for the reader's levels: each level's style, in its mark, and its name. */
function Caption({ config }: { config: LevelConfig }) {
  return (
    <>
      {config.map((level, i) => (
        <Fragment key={level.id}>
          {i > 0 && ' · '}
          {/* Placeholder text (the pattern "{style}: {name}"), for the writer's review. */}
          <LevelMark level={level.id}>{STYLE_WORDS[level.style]}</LevelMark>: {levelWord(config, level.id)}
        </Fragment>
      ))}
    </>
  );
}
