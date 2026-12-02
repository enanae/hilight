/**
 * The settings book's contents page (story S1): "Settings", then one group per
 * part under a small heading with its tab's colour line, and one line per
 * setting group: its name, a dotted leader, and what it is set to now.
 * Tapping a line turns to that page (and tab, inside Try on).
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { getDictionarySetting } from '../../../dictionary/settings';
import { soundsOn, vibrationOn } from '../../../sound/settings';
import { canVibrate } from '../../../sound/vibration';
import { practiceCards, practiceDirection } from '../../../practice/settings';
import { gestureScheme, tapGivesMeaning } from '../../gesture-scheme';
import { clickChangesLevel } from '../../level-ring';
import { fontSize, language, languageName, levels, theme } from '../../state';
import type { SettingsPlace, SettingsPage } from '../../settings-book';
import { moveAfterMark, stopAtKnown } from '../../word-mode';

const THEME_WORDS = { light: 'Light', sepia: 'Sepia', dark: 'Dark', system: 'Device colours' } as const;
const DIRECTION_WORDS = { word: 'word first', meaning: 'meaning first', mixed: 'mixed' } as const;

/** The heading over each part's lines, and the part's colour (its tab's line). */
export const PART_NAMES: Record<Exclude<SettingsPage, 'contents'>, string> = {
  try: 'Try on your book',
  study: 'How you study',
  fix: 'When something looks wrong',
  data: 'Your data',
};

export function ContentsPage({ onGo }: { onGo(place: SettingsPlace): void }): JSX.Element {
  const stored = useStoredSize();
  const lines: Record<Exclude<SettingsPage, 'contents'>, [string, string, SettingsPlace][]> = {
    try: [
      ['Page', `${THEME_WORDS[theme.value]} · ${fontSize.value} px`, { page: 'try', tab: 'page' }],
      ['Word marks', `${levels.value.length} levels`, { page: 'try', tab: 'marks' }],
      ['Taps and clicks', `Tap: ${tapGivesMeaning(gestureScheme.value) ? 'meaning' : 'level'} · click: ${clickChangesLevel.value ? 'level' : 'meaning'}`, { page: 'try', tab: 'taps' }],
      ['Sound', `${soundsOn.value ? 'On' : 'Off'}${canVibrate() ? ` · vibration ${vibrationOn.value ? 'on' : 'off'}` : ''}`, { page: 'try', tab: 'sound' }],
    ],
    study: [
      ['Word by word', `${stopAtKnown.value ? 'Stops at known' : 'Skips known'} · ${moveAfterMark.value ? 'goes on' : 'stays'}`, { page: 'study' }],
      ['Practice', `${practiceCards.value} cards · ${DIRECTION_WORDS[practiceDirection.value]}`, { page: 'study' }],
    ],
    fix: [['Language', `${languageName(language.value)} · ${getDictionarySetting(language.value) ? 'your dictionary' : 'Wiktionary'}`, { page: 'fix' }]],
    data: [['Downloads and privacy', stored ?? 'What leaves this device', { page: 'data' }]],
  };
  return (
    <div class="book-page-body contents">
      <p class="contents-title" aria-hidden="true">
        Settings
      </p>
      {(Object.keys(PART_NAMES) as (keyof typeof PART_NAMES)[]).map((part) => (
        <section key={part} class="contents-group" data-part={part} aria-label={PART_NAMES[part]}>
          <p class="contents-heading" aria-hidden="true">
            {PART_NAMES[part]}
          </p>
          {lines[part].map(([name, value, place]) => (
            <button key={name} type="button" class="contents-line" onClick={() => onGo(place)}>
              <span class="contents-name">{name}</span>
              <span class="contents-leader" aria-hidden="true" />
              <span class="contents-value">{value}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

/** "164 MB": what this site stores on the device, when the browser says. */
function useStoredSize(): string | null {
  const [size, setSize] = useState<string | null>(null);
  useEffect(() => {
    void navigator.storage?.estimate?.().then(
      ({ usage }) => usage !== undefined && setSize(`${Math.round(usage / 1e6)} MB`),
      () => undefined,
    );
  }, []);
  return size;
}
