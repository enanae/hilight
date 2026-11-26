import { useEffect, useState } from 'preact/hooks';
import { targetLanguage, translate, translationLink, translationSupport } from '../../translate/translator';
import { pressedWordSpan } from '../actions';
import { markSentence, sentenceAround, type Sentence } from '../sentence';
import { language, languageName } from '../state';

type State =
  | { kind: 'idle' }
  | { kind: 'working'; progress: number | null }
  | { kind: 'done'; text: string }
  /** The browser cannot translate this pair: a link to a translation site is offered. */
  | { kind: 'link' };

/**
 * A button in the definition popup that translates the sentence the word is
 * in. The sentence's words are marked on the page while its translation shows.
 * `onResize` re-places the popup when the translation appears.
 */
export function SentenceTranslation({ onResize }: { onResize(): void }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [sentence, setSentence] = useState<Sentence | null>(null);
  const from = language.value;
  const to = targetLanguage(from);
  // A phone's share sheet lists its translation apps, which keep their own offline languages.
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // The mark goes with the popup.
  useEffect(() => () => markSentence(null), []);
  useEffect(onResize, [state.kind]);

  async function run(): Promise<void> {
    const span = pressedWordSpan();
    const found = span && sentenceAround(span, from);
    if (!found) return;
    setSentence(found);
    markSentence(found);
    const support = await translationSupport(from, to);
    if (support === 'none') {
      setState({ kind: 'link' });
      return;
    }
    setState({ kind: 'working', progress: support === 'download' ? 0 : null });
    try {
      const text = await translate(found.text, from, to, (progress) => setState({ kind: 'working', progress }));
      setState({ kind: 'done', text });
    } catch (error) {
      console.error('[hilight] sentence translation failed:', error);
      setState({ kind: 'link' });
    }
  }

  if (state.kind === 'idle') {
    return (
      <button type="button" class="word-fix-toggle sentence-translate" onClick={() => void run()}>
        Translate sentence
      </button>
    );
  }
  return (
    <div class="sentence-translation">
      {state.kind === 'working' && (
        <p class="hint" role="status">
          {state.progress === null ? 'Translating...' : `Getting ${languageName(from)} to ${languageName(to)} ready: ${Math.round(state.progress * 100)}%`}
        </p>
      )}
      {state.kind === 'done' && (
        <p class="sentence-translation-text" role="status" lang={to} dir="auto">
          {state.text}
        </p>
      )}
      {state.kind === 'link' && sentence && (
        <p class="hint">
          This browser cannot translate {languageName(from)} here.{' '}
          <a href={translationLink(sentence.text, from, to)} target="_blank" rel="noopener noreferrer">
            Open the sentence in Google Translate
          </a>
          {canShare && (
            <>
              {' '}
              <button type="button" class="word-fix-toggle" onClick={() => void navigator.share({ text: sentence.text }).catch(() => {})}>
                Send it to an app on this phone
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
