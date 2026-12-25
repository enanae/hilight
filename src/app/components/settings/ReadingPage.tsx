/**
 * Settings → Reading (shared parts SP3, drawing 09): grouped rows on cards. A row shows its name on the left and what
 * it is set to on the right; a › only where the row opens a page. Choices that change in place are joined rows on
 * the card (Taps, Clicks), at a fixed height, so nothing below them moves. A choice of one thing on or off is a row
 * with the app's one tick box (Sound, reading words aloud, Vibration, the last sentence); the voice that reads is a joined row. Language has one home, Edits (guidelines GB4).
 */
import { Fragment, type JSX } from 'preact';
import { whileWorking } from '../../while-working';
import { KNOWN, UNKNOWN, type Level } from '../../../types';
import { turnSoundsOn } from '../../sound-feedback';
import { playClip } from '../../../sound/player';
import { listenVoiceChoice, readsAloud, soundsOn, vibrationOn } from '../../../sound/settings';
import { canSpeak } from '../../../sound/speech';
import { canVibrate } from '../../../sound/vibration';
import { builtInVoice, ENGINE_NAMES, hasBuiltInVoices, voiceLeftOut } from '../../../voice/voice-table';
import { gestureScheme, setTapMarks, tapGivesMeaning } from '../../gesture-scheme';
import { hasMouse, hasTouch } from '../../input-modality';
import { clickChangesLevel } from '../../level-ring';
import { firstLevelName, nextLevelOnPath } from '../../level-order';
import type { SettingsPage } from '../../settings-book';
import { fontSize, language, languageName, levels, showsWordParts, theme } from '../../state';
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
        {(canSpeak() || hasBuiltInVoices()) && <TickRow label="Read words aloud when you open them" checked={readsAloud.value} onChange={(on) => (readsAloud.value = on)} />}
        {canSpeak() && hasBuiltInVoices() && <VoiceRow />}
        {canVibrate() && <TickRow label="Vibration" checked={vibrationOn.value} onChange={(on) => (vibrationOn.value = on)} />}
        <TickRow label="Show the parts of long words" checked={showsWordParts.value} onChange={(on) => (showsWordParts.value = on)} />
      </CardSection>
    </div>
  );
}

/**
 * Which voice reads words aloud, where the device has one too (Ane, 17 Dec 2026: HiLight's voice "sounds better than
 * my on device model"). Without a device voice HiLight's is used whatever this says, so the row shows only where
 * there is a choice to make. HiLight has no voice of its own for some languages (Chinese and Thai, 18 Dec 2026): the
 * row says so for the language being learned, since choosing HiLight's changes nothing there (Ane chose HiLight's
 * for Arabic on her iPhone and heard her device's voice, before the big voice worked on iPhones).
 */
function VoiceRow(): JSX.Element {
  // The voice to download is named by its model (Ane, 18 Dec 2026: "HiLight's own voice" is not accurate).
  const lang = language.value;
  const voice = lang ? builtInVoice(lang) : null;
  return (
    <ChoiceRow
      label="Voice for reading aloud"
      hint={lang && voice === null ? noVoiceHint(lang) : undefined}
      options={[
        { value: 'device', label: 'Your device' },
        { value: 'hilight', label: voice ? ENGINE_NAMES[voice.engine] : 'Downloaded' },
      ]}
      value={listenVoiceChoice.value}
      onChange={(value) => (listenVoiceChoice.value = value)}
    />
  );
}

/** Why choosing the downloaded voice changes nothing for this language: none reads it, or not on this device. */
function noVoiceHint(lang: string): string {
  const leftOut = voiceLeftOut(lang);
  return leftOut ? `The ${ENGINE_NAMES[leftOut]} ${languageName(lang)} voice can't be used on iPhone or iPad yet.` : `There is no Piper or Supertonic voice for ${languageName(lang)} yet.`;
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
      // What Set level does, shown the same whichever is chosen (promise F-006).
      hint={<SetLevelSample steps={[UNKNOWN, firstLevel(), KNOWN]} said={`Set level makes a new word ${firstLevelName()} and any other word ${knownName()}.`} />}
      options={[
        { value: 'definition', label: 'Show definition' },
        { value: 'level', label: 'Set level' },
      ]}
      value={marks ? 'level' : 'definition'}
      onChange={(value) => setTapMarks(value === 'level')}
    />
  );
}

/** What a click on a word does: shows its definition (the default, as for a tap), or gives it a level; a right-click does the other. */
function ClicksRow(): JSX.Element {
  return (
    <ChoiceRow
      label="When you click a word"
      // What Set level does with each click, shown the same whichever is chosen (promise F-007); a right-click does the other.
      hint={<SetLevelSample steps={[...clickSteps(), UNKNOWN]} said={`Set level moves a word up one level with each click, and ${knownName()} back to Unknown.`} />}
      options={[
        { value: 'definition', label: 'Show definition' },
        { value: 'level', label: 'Set level' },
      ]}
      value={clickChangesLevel.value ? 'level' : 'definition'}
      onChange={(value) => (clickChangesLevel.value = value === 'level')}
    />
  );
}

/** The level a first mark gives a word: Learning, or the reader's first own level. */
const firstLevel = (): Level => nextLevelOnPath(UNKNOWN);

/** The levels a word goes through, one click at a time, from Unknown up to Known. */
function clickSteps(): Level[] {
  const steps: Level[] = [UNKNOWN];
  while (steps.at(-1) !== KNOWN && steps.length <= levels.value.length) steps.push(nextLevelOnPath(steps.at(-1)!));
  return steps;
}

/**
 * What Set level does, drawn rather than said (design guidelines 7 and 9, nightly clutter review 16 Dec): an "Aa" in
 * each level's mark a word goes through, with arrows between, after the option's name. The sentence is the picture's
 * name for a screen reader.
 */
function SetLevelSample({ steps, said }: { steps: Level[]; said: string }): JSX.Element {
  return (
    <span class="set-level-sample" role="img" aria-label={said}>
      {/* A few words with the picture, so it reads as Set level's and not the row's (guideline 9). */}
      <span class="set-level-sample-name">Set level:</span>
      {steps.map((level, i) => (
        <Fragment key={i}>
          {i > 0 && <Icon name="arrow-right" size="1em" class="set-level-sample-arrow" />}
          <LevelMark level={level}>Aa</LevelMark>
        </Fragment>
      ))}
    </span>
  );
}

/** The last level's name: Known, unless the reader renamed it. */
const knownName = (): string => levels.value.at(-1)?.name ?? 'Known';

/** Sound's play button: hear the marker on paper a level makes. */
function PlaySound(): JSX.Element {
  return (
    <button type="button" class="settings-play" aria-label="Play the sound made when you set a level" onClick={whileWorking(() => playClip('stroke', { share: 0.6 }))}>
      <Icon name="play" size={16} />
    </button>
  );
}
