/**
 * Settings → Word levels: the reader's levels in order, each with a preview of
 * its mark, its name, its style and its colour; levels can be added (up to
 * four between unknown and known), removed, moved up and down, and the whole
 * list reset. Every change applies at once (see word-levels.ts for the marks).
 * All text here is placeholder text, for the writer's review.
 */
import { useEffect, useId, useState } from 'preact/hooks';
import {
  CURATED_COLOURS,
  DEFAULT_LEVELS,
  isDefaultLevels,
  LEVEL_STYLES,
  MAX_READER_LEVELS,
  moveLevel,
  updateLevel,
  type CuratedColour,
  type LevelDef,
  type LevelStyle,
} from '../../levels/config';
import { colourValues, contrastRatio, parseColour, TEXT_CONTRAST } from '../../levels/marks';
import { KNOWN, UNKNOWN, type Level } from '../../types';
import { formatCount } from '../format';
import { fontSample, language, levels, theme } from '../state';
import { addReaderLevel, removeReaderLevel, wordsAtLevel } from '../word-levels';
import { LevelMark } from './LevelMark';
import { SegmentedChoice } from './ThemeChoice';
import { unknownChoice } from '../unknown-choice';
import type { UnknownChoice } from '../../levels/unknown-choice';

const COLOUR_NAMES: Record<CuratedColour, string> = {
  violet: 'Violet',
  blue: 'Blue',
  teal: 'Teal',
  green: 'Green',
  amber: 'Amber',
  orange: 'Orange',
  red: 'Red',
  grey: 'Grey',
};

const STYLE_NAMES: Record<LevelStyle, string> = { underline: 'Underline', highlight: 'Highlight', text: 'Text', none: 'No mark' };

/** A word of the current language's sample sentence, for the previews: the first word, or the first two characters of a script without spaces. */
function sampleWord(code: string): { word: string; lang: string } {
  const { text, lang } = fontSample(code);
  const words = text.split(/\s+/).map((w) => w.replace(/[.,!?。]/g, ''));
  const word = /^(ja|zh|th)$/.test(lang) ? [...text].slice(0, 2).join('') : (words.find((w) => [...w].length >= 4) ?? words[0] ?? text);
  return { word, lang };
}

/**
 * The shade of a colour that the level's style draws: the tint for Highlight, the line for Underline, the text
 * shade for Text (and for "No mark", which draws nothing, so the circle keeps the colour's name shade).
 */
function shown(colour: LevelDef['color'], style: LevelStyle): string {
  const { line, tint, text } = colourValues(colour);
  return style === 'highlight' ? tint : style === 'underline' ? line : text;
}

/** A CSS colour value as #rrggbb, or undefined. */
function toHex(value: string): string | undefined {
  const rgb = parseColour(value);
  return rgb ? `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}` : undefined;
}

/** A token's value on the page now (the scheme in use). */
function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function WordLevelSettings() {
  const config = levels.value;
  const sample = sampleWord(language.value);
  const middle = config.length - 2;
  const [adding, setAdding] = useState(false);
  return (
    <section class="settings-section word-levels" aria-labelledby="word-levels-title">
      <h3 id="word-levels-title">Word levels</h3>
      <p class="setting-hint">How each level is marked in the book, and what it is called. Tap a word to move it to the next level.</p>
      <ol class="level-list">
        {config.map((level, i) => (
          <LevelRow key={level.id} level={level} index={i} count={config.length} sample={sample} />
        ))}
      </ol>
      <div class="level-actions">
        <button
          type="button"
          class="btn-secondary"
          disabled={middle >= MAX_READER_LEVELS || adding}
          onClick={async () => {
            setAdding(true);
            try {
              await addReaderLevel();
            } finally {
              setAdding(false);
            }
          }}
        >
          Add a level
        </button>
        <button
          type="button"
          class="btn-quiet"
          aria-label="Reset word levels to default"
          disabled={isDefaultLevels(config)}
          onClick={() => (levels.value = DEFAULT_LEVELS)}
        >
          Reset to default
        </button>
      </div>
      {middle >= MAX_READER_LEVELS && <p class="setting-hint">You can have up to {MAX_READER_LEVELS} levels between Unknown and Known.</p>}
      <UnknownChoiceSetting />
    </section>
  );
}

const UNKNOWN_CHOICE_OPTIONS: { value: UnknownChoice; label: string }[] = [
  { value: 'button', label: 'Unknown button' },
  { value: 'again', label: 'Tap level again' },
];

/** How a word or phrase gets back to unknown in its level row (unknown-choice.ts), a trial of two ways. Placeholder text, for the writer. */
function UnknownChoiceSetting() {
  return (
    <SegmentedChoice
      label="Back to unknown"
      options={UNKNOWN_CHOICE_OPTIONS}
      value={unknownChoice.value}
      onChange={(value) => (unknownChoice.value = value)}
      stacked
      hint="Unknown button: the levels of a word or phrase include Unknown. Tap level again: no Unknown button; tap the level that is pressed to make it unknown again."
    />
  );
}

function LevelRow({ level, index, count, sample }: { level: LevelDef; index: number; count: number; sample: { word: string; lang: string } }) {
  const id = useId();
  const own = level.id !== UNKNOWN && level.id !== KNOWN;
  const [removing, setRemoving] = useState<{ words: number; languages: number } | null>(null);
  const change = (patch: Partial<Omit<LevelDef, 'id'>>) => (levels.value = updateLevel(levels.value, level.id, patch));

  async function askRemove(): Promise<void> {
    const words = await wordsAtLevel(level.id);
    const total = [...words.values()].reduce((n, list) => n + list.length, 0);
    if (total === 0) await removeReaderLevel(level.id, UNKNOWN);
    else setRemoving({ words: total, languages: words.size });
  }

  return (
    <li class="level-row" aria-labelledby={`${id}-name`}>
      <div class="level-head">
        <span class="level-preview book-lang" lang={sample.lang} aria-hidden="true">
          <LevelMark level={level.id}>{sample.word}</LevelMark>
        </span>
        <NameField id={`${id}-name`} level={level} />
      </div>
      {removing ? (
        <RemoveQuestion level={level} {...removing} onDone={() => setRemoving(null)} />
      ) : (
        <>
          <StyleChoice level={level} onChange={(style) => change({ style })} />
          <ColourChoice level={level} onChange={(color) => change({ color })} />
          {own && (
            <div class="level-tools">
              <button type="button" class="btn-quiet level-tool" aria-label={`Move ${level.name} up`} disabled={index <= 1} onClick={() => (levels.value = moveLevel(levels.value, level.id, -1))}>
                Move up
              </button>
              <button
                type="button"
                class="btn-quiet level-tool"
                aria-label={`Move ${level.name} down`}
                disabled={index >= count - 2}
                onClick={() => (levels.value = moveLevel(levels.value, level.id, 1))}
              >
                Move down
              </button>
              <button type="button" class="btn-quiet level-tool level-remove-btn" aria-label={`Remove ${level.name}`} onClick={() => void askRemove()}>
                Remove
              </button>
            </div>
          )}
        </>
      )}
    </li>
  );
}

/** The name, saved as it is typed; emptied, it shows the saved name again when left. */
function NameField({ id, level }: { id: string; level: LevelDef }) {
  const [draft, setDraft] = useState(level.name);
  // Another change (reset, a restore) shows the new name; the reader's own typing, spaces included, is kept.
  useEffect(() => setDraft((d) => ([...d.trim()].slice(0, 24).join('').trim() === level.name ? d : level.name)), [level.name]);
  return (
    <input
      id={id}
      type="text"
      class="input-full level-name"
      aria-label="Level name"
      maxLength={24}
      value={draft}
      onInput={(e) => {
        const value = e.currentTarget.value;
        setDraft(value);
        if (value.trim()) levels.value = updateLevel(levels.value, level.id, { name: value });
      }}
      onBlur={() => setDraft(level.name)}
    />
  );
}

function StyleChoice({ level, onChange }: { level: LevelDef; onChange(style: LevelStyle): void }) {
  const id = useId();
  const styles: readonly LevelStyle[] = LEVEL_STYLES;
  return (
    <div class="level-field" role="radiogroup" aria-label={`Style of ${level.name}`}>
      <div class="settings-segmented level-styles">
        {styles.map((style) => (
          <label class="settings-segment" key={style}>
            <input type="radio" name={id} value={style} checked={level.style === style} onChange={() => onChange(style)} />
            <span class={`level-style-sample level-style-${style}`} aria-hidden="true">
              Aa
            </span>
            {STYLE_NAMES[style]}
          </label>
        ))}
      </div>
    </div>
  );
}

function ColourChoice({ level, onChange }: { level: LevelDef; onChange(color: LevelDef['color']): void }) {
  const id = useId();
  void theme.value;
  const custom = level.color.startsWith('#') ? level.color : null;
  const ratio = custom && level.style === 'text' ? contrastRatio(custom, token('--bg')) : null;
  const pickerValue = custom ?? toHex(token(`--mark-${level.color}-text`));
  return (
    <div class="level-field">
      <div class="level-colours" role="radiogroup" aria-label={`Colour of ${level.name}`}>
        {CURATED_COLOURS.map((colour) => (
          <label key={colour} class="level-swatch" title={COLOUR_NAMES[colour]} style={{ '--swatch': shown(colour, level.style) }}>
            <input type="radio" name={id} value={colour} aria-label={COLOUR_NAMES[colour]} checked={level.color === colour} onChange={() => onChange(colour)} />
          </label>
        ))}
        {custom && (
          <label class="level-swatch" title={custom} style={{ '--swatch': shown(custom as LevelDef['color'], level.style) }}>
            <input type="radio" name={id} value={custom} aria-label={`Your colour ${custom}`} checked onChange={() => onChange(custom)} />
          </label>
        )}
        <label class="btn-secondary level-other">
          <input type="color" class="level-picker" value={pickerValue} onInput={(e) => onChange(e.currentTarget.value.toLowerCase() as `#${string}`)} />
          Other colour…
        </label>
      </div>
      {ratio !== null && ratio < TEXT_CONTRAST && (
        <p class="setting-hint level-warning" role="status">
          This colour is hard to read as text on this page ({ratio.toFixed(1)} to 1; text needs {TEXT_CONTRAST} to 1).
        </p>
      )}
    </div>
  );
}

/** Asked in place when a level with saved words is removed: where the words go. */
function RemoveQuestion({ level, words, languages, onDone }: { level: LevelDef; words: number; languages: number; onDone(): void }) {
  const id = useId();
  const others = levels.value.filter((l) => l.id !== level.id);
  const at = levels.value.findIndex((l) => l.id === level.id);
  const [target, setTarget] = useState<Level>(levels.value[at - 1]?.id ?? UNKNOWN);
  const many = (n: number, one: string, more: string) => `${formatCount(n)} ${n === 1 ? one : more}`;
  return (
    <div class="level-remove" role="group" aria-labelledby={`${id}-q`}>
      <p id={`${id}-q`} class="setting-hint">
        {many(words, 'word', 'words')} in {many(languages, 'language', 'languages')} {words === 1 ? 'is' : 'are'} at “{level.name}”. Move them to:
      </p>
      <select class="settings-select" aria-label="Move the words to" value={target} onChange={(e) => setTarget(Number(e.currentTarget.value) as Level)}>
        {others.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      <span class="level-remove-answers">
        <button
          type="button"
          class="btn-danger"
          onClick={async () => {
            await removeReaderLevel(level.id, target);
            onDone();
          }}
        >
          Remove level
        </button>
        <button type="button" class="btn-secondary" onClick={onDone}>
          Cancel
        </button>
      </span>
    </div>
  );
}
