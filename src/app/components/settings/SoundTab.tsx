/**
 * Try on your book → Sound (story S5): the switch for the app's few sounds,
 * one row per sound with a button that plays it (whether sounds are on or not,
 * so it can be heard before choosing), and vibration where the device has it.
 */
import type { JSX } from 'preact';
import { turnSoundsOn } from '../../../sound/feedback';
import { playClip, type Clip, type PlayOptions } from '../../../sound/player';
import { soundsOn, vibrationOn } from '../../../sound/settings';
import { canVibrate } from '../../../sound/vibration';
import { BookSwitch } from './parts';

/** The moments that make a sound, and the clip each plays (as sound/feedback.ts plays them). */
const SOUNDS: readonly { name: string; clip: Clip; options?: PlayOptions }[] = [
  { name: 'A level set', clip: 'stroke', options: { share: 0.6 } },
  { name: 'A word marked known', clip: 'tick' },
  { name: 'A phrase saved', clip: 'stroke', options: { rate: 0.9 } },
  { name: 'A definition opened', clip: 'page' },
  { name: 'Practice: missed it', clip: 'touch' },
];

export function SoundTab(): JSX.Element {
  return (
    <div class="try-tab">
      <BookSwitch
        label="Sounds"
        hint="Marker on paper when you set a level; reading itself stays silent"
        checked={soundsOn.value}
        onChange={(on) => (on ? turnSoundsOn() : (soundsOn.value = false))}
      />
      <ul class="sound-rows">
        {SOUNDS.map(({ name, clip, options }) => (
          <li key={name} class="sound-row">
            <span>{name}</span>
            <button type="button" class="sound-play" aria-label={`Play: ${name}`} onClick={() => void playClip(clip, options)}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M3 1.5v11l9-5.5z" fill="currentColor" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      {canVibrate() && <BookSwitch label="Vibration" hint="When a held word opens its levels, and when a practice session ends" checked={vibrationOn.value} onChange={(on) => (vibrationOn.value = on)} />}
    </div>
  );
}
