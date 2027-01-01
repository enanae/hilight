/**
 * Settings → Reading → Opening a word (25 Dec 2026: readers looked for these under Reading, not under Study): what a tap
 * or a click on a word does, when its definition shows, and whether it is read aloud, and by which voice.
 */
import { Fragment, type JSX } from 'preact';
import { readerLevels, type LevelConfig } from '../../../levels/config';
import { listenVoiceChoice, readsAloud } from '../../../sound/settings';
import { canSpeak } from '../../../sound/speech';
import { KNOWN, UNKNOWN, type Level } from '../../../types';
import { offerNewerVoiceAgain } from '../../voice-download';
import { builtInVoice, ENGINE_NAMES, hasBuiltInVoices, voiceLeftOut } from '../../../voice/voice-table';
import { gestureScheme, setTapMarks, tapGivesMeaning } from '../../gesture-scheme';
import { hasMouse, hasTouch } from '../../input-modality';
import { firstLevelName, nextLevelOnPath, offPath } from '../../level-order';
import { clickChangesLevel } from '../../level-ring';
import { sampleWords } from '../../sample-sentences';
import { coverLearning, language, languageName, levels, showsWordParts } from '../../state';
import { definitionShown, type DefinitionShown } from '../../word-sheet';
import { Icon } from '../Icon';
import { LevelMark } from '../LevelMark';
import { LevelSample } from '../LevelSample';
import { ShowDefinitionPicture } from '../word-panel/ShowDefinition';
import { CardSection, ChoiceRow, TickRow } from './parts';

/** Whether a phone's low sheet shows the definition at once (story LP6). */
const DEFINITION_OPTIONS: { value: DefinitionShown; label: string }[] = [
  { value: 'always', label: 'At once' },
  { value: 'tap', label: 'After I tap Show definition' },
];

export function OpeningPage(): JSX.Element {
  const readsWords = canSpeak() || hasBuiltInVoices();
  return (
    <div class="book-page-body settings-rows">
      <CardSection title="Definition">
        {hasTouch() && <TapsRow />}
        {hasMouse() && <ClicksRow />}
        {/* Only the phone's low panel covers the definition, so the choice is offered on touch screens only (B1, F-030). */}
        {hasTouch() && <ChoiceRow label="Show the definition" options={DEFINITION_OPTIONS} value={definitionShown.value} onChange={(value) => (definitionShown.value = value)} />}
        <TickRow
          label={coverLabel(levels.value, offPath.value)}
          sample={coverLearning.value && <CoveredSample />}
          checked={coverLearning.value}
          onChange={(on) => (coverLearning.value = on)}
        />
        <TickRow label="Show the parts of long words" checked={showsWordParts.value} onChange={(on) => (showsWordParts.value = on)} />
      </CardSection>
      {readsWords && (
        <CardSection title="Reading aloud">
          <TickRow label="Read words and phrases aloud when you open them" checked={readsAloud.value} onChange={(on) => (readsAloud.value = on)} />
          {canSpeak() && hasBuiltInVoices() && <VoiceRow />}
        </CardSection>
      )}
    </div>
  );
}

/**
 * The switch's label, by the reader's own levels (F-033): every level on the path between Unknown and Known is covered
 * (panel-state.ts coversLevel), so each is named as the reader named it. "Cover the definition of Learning and Familiar words".
 */
export function coverLabel(config: LevelConfig, off: ReadonlySet<Level>): string {
  const names = readerLevels(config)
    .filter((level) => !off.has(level.id))
    .map((level) => level.name);
  if (names.length === 0) return 'Cover the definition of Learning words';
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `Cover the definition of ${list} words`;
}

/** What a covered definition looks like, shown while the setting is on: a Learning word, and the word panel's Show definition in its definition's place. */
function CoveredSample(): JSX.Element {
  const first = readerLevels(levels.value)[0];
  const { words, lang, dir } = sampleWords(language.value);
  return (
    <span class="covered-sample" role="img" aria-label={`For example: a ${first?.name ?? 'Learning'} word with its definition covered, and Show definition`}>
      <LevelMark level={first?.id ?? 1} class="covered-sample-word book-lang" lang={lang}>
        <bdi dir={dir}>{words[1]}</bdi>
      </LevelMark>
      <ShowDefinitionPicture />
    </span>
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
      onChange={(value) => {
        listenVoiceChoice.value = value;
        if (lang && value === 'hilight') offerNewerVoiceAgain(lang);
      }}
    />
  );
}

/** Why choosing the downloaded voice changes nothing for this language: none reads it, or not on this device. */
function noVoiceHint(lang: string): string {
  const leftOut = voiceLeftOut(lang);
  return leftOut ? `The ${ENGINE_NAMES[leftOut]} ${languageName(lang)} voice can't be used on iPhone or iPad yet.` : `There is no Piper or Supertonic voice for ${languageName(lang)} yet.`;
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
          <LevelSample level={level} />
        </Fragment>
      ))}
    </span>
  );
}

/** The last level's name: Known, unless the reader renamed it. */
const knownName = (): string => levels.value.at(-1)?.name ?? 'Known';
