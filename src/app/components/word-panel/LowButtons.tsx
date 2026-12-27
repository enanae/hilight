/** The low panel's small parts that a word's line and a marked phrase's panel share: Listen, Open in Vocabulary, and how often a phrase is in the book. */
import { ACTION_KEYS } from '../../action-keys';
import { formatCount } from '../../format';
import { listen, voiceWorking } from '../../listen';
import { pressedFirst } from '../../while-working';
import { Icon } from '../Icon';

/** Listen, a round button beside the word: its own press, which does not open the page. */
export function ListenButton({ say, lang }: { say: string; lang: string }) {
  // While HiLight's voice downloads or speaks for the first time, the button shows it is working, its download filling it
  // as Translate the sentence's does.
  const working = voiceWorking.value?.lang === lang ? voiceWorking.value : null;
  return (
    <button
      type="button"
      class={working ? 'panel-button word-panel-low-listen word-panel-low-working' : 'panel-button word-panel-low-listen'}
      aria-busy={working !== null}
      style={working?.fraction ? { '--done': `${Math.round(working.fraction * 100)}%` } : undefined}
      aria-label="Listen"
      title={working?.fraction ? `Downloading the voice: ${Math.round(working.fraction * 100)}%` : `Listen (${ACTION_KEYS.listen})`}
      aria-keyshortcuts={ACTION_KEYS.listen}
      onClick={(event) => {
        event.stopPropagation();
        void listen(say, lang);
      }}
    >
      <Icon name="play" />
    </button>
  );
}

/**
 * Details: the word's or the phrase's page in Vocabulary. Named since 27 Dec 2026 (buttons round, 42 simulated readers):
 * nobody could guess Vocabulary's icon alone, and "Vocabulary" was read as the list of all saved words.
 */
export function OpenInVocabulary({ onPress }: { onPress: () => void }) {
  return (
    <button
      type="button"
      class="panel-button word-panel-low-open"
      title={`Open in Vocabulary (${ACTION_KEYS.vocabulary})`}
      aria-keyshortcuts={ACTION_KEYS.vocabulary}
      onClick={(event) => {
        event.stopPropagation();
        pressedFirst(onPress)(event);
      }}
    >
      Details
      <Icon name="chevron-right" class="btn-arrow" />
    </button>
  );
}

/**
 * A phrase's count in the book: a repeat sign and a number (Ane, 10 Dec: words beside Translate the sentence read as
 * "translate it once"). On the line, not raised: no superscript counts. It fades in once counted, in room kept free for
 * it, so nothing moves under the finger.
 */
export function TimesInBook({ times }: { times: number }) {
  const said = times === 1 ? 'Once in this book' : `${formatCount(times)} times in this book`;
  return (
    <span class="word-panel-low-times hl-arrived" role="img" aria-label={said} title={said}>
      {/* A repeat sign and "×4" (walkthrough, 10 Dec: two readers took the book's icon and "4" for a page number;
          four simulated readers all read this as "comes 4 times"). */}
      <Icon name="repeat" />
      <span aria-hidden="true">×{formatCount(times)}</span>
    </span>
  );
}
