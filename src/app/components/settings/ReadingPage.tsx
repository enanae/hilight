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
import { firstLevelName } from '../../level-order';
import type { SettingsPage } from '../../settings-book';
import { fontSize, levels, showsWordParts, theme } from '../../state';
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
      // What Set level does, said the same whichever is chosen (promise F-006).
      hint={`Set level makes a new word ${firstLevelName()} and any other word ${knownName()}.`}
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
      // What Set level does with each click, the same whichever is chosen (promise F-007); a right-click does the other.
      hint={`Set level moves a word up one level with each click, and ${knownName()} back to Unknown.`}
      options={[
        { value: 'level', label: 'Set level' },
        { value: 'definition', label: 'Show definition' },
      ]}
      value={clickChangesLevel.value ? 'level' : 'definition'}
      onChange={(value) => (clickChangesLevel.value = value === 'level')}
    />
  );
}

/** The last level's name: Known, unless the reader renamed it. */
const knownName = (): string => levels.value.at(-1)?.name ?? 'Known';

/** Sound's play button: hear the marker on paper a level makes. */
function PlaySound(): JSX.Element {
  return (
    <button type="button" class="settings-play" aria-label="Play the sound made when you set a level" onClick={() => void playClip('stroke', { share: 0.6 })}>
      <Icon name="play" size={16} />
    </button>
  );
}
