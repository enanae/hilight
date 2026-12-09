/**
 * Settings → Reading (shared parts SP3, drawing 09): grouped rows on cards. A row shows its name on the left and what
 * it is set to on the right; a › only where the row opens a page. Choices that change in place are joined rows on
 * the card (Taps, Clicks), at a fixed height, so nothing below them moves. A choice of one thing on or off is a row
 * with the app's one tick box (Sound, Vibration, the last sentence). Language has one home, Edits (guidelines GB4).
 */
import type { JSX } from 'preact';
import { turnSoundsOn } from '../../../sound/feedback';
import { playClip } from '../../../sound/player';
import { soundsOn, vibrationOn } from '../../../sound/settings';
import { canVibrate } from '../../../sound/vibration';
import { gestureScheme, setTapMarks, tapGivesMeaning } from '../../gesture-scheme';
import { hasMouse, hasTouch } from '../../input-modality';
import { clickChangesLevel } from '../../level-ring';
import type { SettingsPage } from '../../settings-book';
import { readerLevels } from '../../../levels/config';
import { fontSize, language, levels, samplePage, sampleWords, showLastSeen, showsWordParts, theme } from '../../state';
import { Icon } from '../Icon';
import { LevelMark } from '../LevelMark';
import { TickRow, CardSection, ChoiceRow, PageRow } from './parts';

const THEME_WORDS = { light: 'Light', sepia: 'Sepia', dark: 'Dark', system: 'Same as device' } as const;

export function ReadingPage({ onGo }: { onGo(page: SettingsPage): void }): JSX.Element {
  return (
    <div class="book-page-body settings-rows">
      <CardSection title="Reading">
        <PageRow label="Text" value={`${THEME_WORDS[theme.value]} · ${fontSize.value}`} onClick={() => onGo('text')} />
        <PageRow label="Levels and how they look" value={<LevelSamples />} onClick={() => onGo('levels')} />
        {hasTouch() && <TapsRow />}
        {hasMouse() && <ClicksRow />}
        <TickRow label="Sound" beside={<PlaySound />} checked={soundsOn.value} onChange={(on) => (on ? turnSoundsOn() : (soundsOn.value = false))} />
        {canVibrate() && <TickRow label="Vibration" checked={vibrationOn.value} onChange={(on) => (vibrationOn.value = on)} />}
        <TickRow label="Show the sentence where I last looked it up" sample={<LastSeenSample />} checked={showLastSeen.value} onChange={(on) => (showLastSeen.value = on)} />
        <TickRow label="Show the parts of long words" checked={showsWordParts.value} onChange={(on) => (showsWordParts.value = on)} />
      </CardSection>
    </div>
  );
}

/** The levels as the level row draws them: an "Aa" in each level's mark (style guide 2.11). */
function LevelSamples(): JSX.Element {
  return (
    <span class="settings-level-samples" aria-label={levels.value.map((level) => level.name).join(', ')}>
      {levels.value.map((level) => (
        <LevelMark key={level.id} level={level.id}>
          Aa
        </LevelMark>
      ))}
    </span>
  );
}

/** What a tap on a word does: shows its definition, or gives it a level (QM2). */
function TapsRow(): JSX.Element {
  const marks = !tapGivesMeaning(gestureScheme.value);
  return (
    <ChoiceRow
      label="When you tap a word"
      options={[
        { value: 'definition', label: 'Show definition' },
        { value: 'level', label: 'Set level' },
      ]}
      value={marks ? 'level' : 'definition'}
      onChange={(value) => setTapMarks(value === 'level')}
    />
  );
}

/** What a click on a word does: gives it a level (the default), or shows its definition; a right-click does the other. */
function ClicksRow(): JSX.Element {
  return (
    <ChoiceRow
      label="When you click a word"
      options={[
        { value: 'level', label: 'Set level' },
        { value: 'definition', label: 'Show definition' },
      ]}
      value={clickChangesLevel.value ? 'level' : 'definition'}
      onChange={(value) => (clickChangesLevel.value = value === 'level')}
    />
  );
}

/** Sound's play button: hear the marker on paper a level makes. */
function PlaySound(): JSX.Element {
  return (
    <button type="button" class="settings-play" aria-label="Play the sound made when you set a level" onClick={() => void playClip('stroke', { share: 0.6 })}>
      <Icon name="play" size={16} />
    </button>
  );
}

/**
 * What the setting adds under a definition: a Learning word and its definition, then the sentence it was last met in.
 * In the open book's language, with the start page's sample sentence and its word being learned (the dog); English
 * where the language has none. It was always Spanish ("casa … una casa pequeña"), which a reader of Norwegian, German
 * or French took for a slip (R21 daniel-13, kasia-13, rosa-14).
 */
function LastSeenSample(): JSX.Element {
  const learning = readerLevels(levels.value)[0]?.id ?? 1;
  const sample = lastSeenSample(language.value);
  const { lang, dir } = sample;
  return (
    <span class="last-seen-sample" aria-label={`For example: ${sample.word}, ${sample.meaning}, and under it the sentence ${sample.sentence}`}>
      <span class="last-seen-sample-head" aria-hidden="true">
        <LevelMark level={learning} lang={lang}>
          {sample.word}
        </LevelMark>{' '}
        {sample.meaning}
      </span>
      <span class="last-seen-sample-sentence book-lang" lang={lang} dir={dir} aria-hidden="true">
        {sample.before}
        <LevelMark level={learning}>{sample.inSentence}</LevelMark>
        {sample.after}
      </span>
    </span>
  );
}

/**
 * The sample's word, its meaning and its sentence in a language: the dog of the start page's sample sentence
 * (state.ts samplePage), as the dictionary lists it, with its meaning in English; for English, a meaning in words.
 */
export function lastSeenSample(code: string): {
  word: string;
  meaning: string;
  before: string;
  inSentence: string;
  after: string;
  sentence: string;
  lang: string;
  dir: 'ltr' | 'rtl';
} {
  const page = samplePage(code) ?? samplePage('en')!;
  const { words } = sampleWords(page.lang);
  const before = page.before + page.fox + page.between;
  return {
    word: words[1],
    meaning: page.lang === 'en' ? 'an animal kept as a pet' : 'dog',
    before,
    inSentence: page.dog,
    after: page.after,
    sentence: before + page.dog + page.after,
    lang: page.lang,
    dir: page.dir,
  };
}
