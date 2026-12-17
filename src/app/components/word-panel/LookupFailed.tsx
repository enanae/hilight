/**
 * What the word panel says when a lookup did not reach the dictionary or was not answered in time, with Try again.
 */
import { retryDefinition } from '../../actions';

/** A lookup that did not reach the dictionary or was not answered in time: what happened, and Try again. Also on the Define tab. */
export function LookupFailed({ reason }: { reason: 'offline' | 'timeout' }) {
  return (
    <div class="here-meaning here-failed">
      <p class="here-note">{lookupFailedText(reason)}</p>
      <div class="here-actions">
        <button type="button" class="btn btn-secondary btn-small" onClick={retryDefinition}>
          Try again
        </button>
      </div>
    </div>
  );
}

/** What the word panel and the word's page say when the dictionary has no definition for a word. */
export const NO_DEFINITION = 'Could not find a definition for this word.';

/** What a failed lookup says, in the panel and to a screen reader. */
export function lookupFailedText(reason: 'offline' | 'timeout'): string {
  return reason === 'offline' ? 'Could not reach the dictionary. Check your internet connection, then try again. You can still mark words.' : 'The lookup took too long. Try again in a moment.';
}
