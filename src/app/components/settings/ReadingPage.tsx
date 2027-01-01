/**
 * Settings → Reading (25 Dec 2026, 12 simulated readers: in 16 of 39 tries they first went to a wrong place, and in none
 * of 32 with this order): four rows that each open a page about one thing, with a line under the name that says what is
 * there. The hand, the sound and the vibration are about no single page, so they are here.
 */
import type { JSX } from 'preact';
import { whileWorking } from '../../while-working';
import { turnSoundsOn } from '../../sound-feedback';
import { playClip } from '../../../sound/player';
import { soundsOn, vibrationOn } from '../../../sound/settings';
import { canVibrate } from '../../../sound/vibration';
import { hasTouch } from '../../input-modality';
import type { SettingsPage } from '../../settings-book';
import { levels } from '../../state';
import { readingHand, type ReadingHand } from '../../word-sheet';
import { Icon } from '../Icon';
import { LevelSample } from '../LevelSample';
import { TickRow, CardSection, ChoiceRow, FactRow } from './parts';

/** Which end of the word panel ‹ and Ignore take (story LP7). */
const HAND_OPTIONS: { value: ReadingHand; label: string }[] = [
  { value: 'right', label: 'Right hand' },
  { value: 'left', label: 'Left hand' },
];

export function ReadingPage({ onGo }: { onGo(page: SettingsPage): void }): JSX.Element {
  return (
    <div class="book-page-body settings-rows">
      <CardSection title="Reading">
        <FactRow label="Page and text" hint="Colours, text size, and the bars at the top and bottom" onClick={() => onGo('text')} />
        <FactRow label="Opening a word" hint={`What happens when you ${hasTouch() ? 'tap' : 'click'}, when you see the definition, and reading aloud`} onClick={() => onGo('opening')} />
        <FactRow label="Marking words" hint="Names on the level buttons, Next word, and marking a whole page Known" onClick={() => onGo('marking')} />
        <FactRow label="Levels and how they look" hint="Add or rename levels, change colours, and make underlines thicker" value={<LevelSamples />} onClick={() => onGo('levels')} />
      </CardSection>
      <CardSection title={canVibrate() ? 'Hand, sound and vibration' : 'Hand and sound'}>
        <ChoiceRow label={hasTouch() ? 'I hold my phone in my' : 'I mostly use my'} options={HAND_OPTIONS} value={readingHand.value} onChange={(value) => (readingHand.value = value)} />
        <TickRow label="Sound when you set a level" beside={<PlaySound />} checked={soundsOn.value} onChange={(on) => (on ? turnSoundsOn() : (soundsOn.value = false))} />
        {canVibrate() && <TickRow label="Vibration" checked={vibrationOn.value} onChange={(on) => (vibrationOn.value = on)} />}
      </CardSection>
    </div>
  );
}

/** The levels as the level row draws them: an "Aa" in each level's mark (style guide 2.11). */
function LevelSamples(): JSX.Element {
  return (
    <span class="settings-level-samples" aria-label={levels.value.map((level) => level.name).join(', ')}>
      {levels.value.map((level) => (
        <LevelSample key={level.id} level={level.id} />
      ))}
    </span>
  );
}

/** Sound's play button: hear the marker on paper a level makes. */
function PlaySound(): JSX.Element {
  return (
    <button type="button" class="settings-play" aria-label="Play the sound made when you set a level" onClick={whileWorking(() => playClip('stroke', { share: 0.6 }))}>
      <Icon name="listen" size={16} />
    </button>
  );
}
