import { useEffect, useState } from 'preact/hooks';
import { targetLanguage, translate, TranslationDownloadError, translationLink, translationSupport } from '../../translate/translator';
import { pressedWordSpan } from '../actions';
import { markSentence, sentenceAround, type Sentence } from '../sentence';
import { language, languageName } from '../state';

type State =
  | { kind: 'idle' }
  /** Translating here first needs a download: the reader is asked before it starts. */
  | { kind: 'ask'; downloadMb: number; memoryMb: number }
  | { kind: 'working'; progress: number | null }
  | { kind: 'done'; text: string }
  /** The browser cannot translate this pair: a link to a translation site is offered. */
  | { kind: 'link' }
  /** The download of the translation files failed: the reason, a way to try again, and the link. */
  | { kind: 'failed'; message: string };

/**
 * A button in the definition popup that translates the sentence the word is
 * in. The sentence's words are marked on the page while its translation shows.
 * `onResize` re-places the popup when the translation appears. With `phrase`
 * (the phrase sheet, src/phrases/) that text is translated instead, at once,
 * without the button; its words carry their own mark. `onTranslated` hears the translation
 * once there is one (the phrase sheet keeps it when the phrase is saved).
 */
export function SentenceTranslation({ onResize, phrase, onTranslated }: { onResize(): void; phrase?: string; onTranslated?(text: string): void }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [sentence, setSentence] = useState<Sentence | null>(null);
  const from = language.value;
  const to = targetLanguage(from);
  // A phone's share sheet lists its translation apps, which keep their own offline languages.
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const noun = phrase === undefined ? 'sentence' : 'phrase';
  // The mark goes with the popup.
  useEffect(() => () => markSentence(null), []);
  useEffect(onResize, [state.kind]);
  useEffect(() => {
    if (phrase !== undefined) void run();
  }, []);

  async function run(): Promise<void> {
    const span = phrase === undefined ? pressedWordSpan() : null;
    const found = phrase !== undefined ? { text: phrase, spans: [] } : span && sentenceAround(span, from);
    if (!found) return;
    setSentence(found);
    if (phrase === undefined) markSentence(found);
    const support = await translationSupport(from, to);
    if (support === 'none') {
      setState({ kind: 'link' });
      return;
    }
    if (typeof support === 'object') {
      setState({ kind: 'ask', downloadMb: support.downloadMb, memoryMb: support.memoryMb });
      return;
    }
    await go(found, support === 'download');
  }

  async function go(found: Sentence, downloading: boolean): Promise<void> {
    setState({ kind: 'working', progress: downloading ? 0 : null });
    try {
      const text = await translate(found.text, from, to, (progress) => setState({ kind: 'working', progress: progress < 1 ? progress : null }));
      setState({ kind: 'done', text });
      onTranslated?.(text);
    } catch (error) {
      console.error('[hilight] sentence translation failed:', error);
      setState(error instanceof TranslationDownloadError ? { kind: 'failed', message: error.message } : { kind: 'link' });
    }
  }

  if (state.kind === 'idle' && phrase === undefined) {
    return (
      <button type="button" class="word-fix-toggle sentence-translate" onClick={() => void run()}>
        Translate sentence
      </button>
    );
  }
  return (
    <div class="sentence-translation" role="status">
      {state.kind === 'idle' && <p class="hint">Translating...</p>}
      {state.kind === 'working' && (
        <p class="hint">
          {state.progress === null ? 'Translating...' : `Getting ${languageName(from)} to ${languageName(to)} ready: ${Math.round(state.progress * 100)}%`}
        </p>
      )}
      {state.kind === 'ask' && sentence && (
        <>
          <p class="question-main">
            To translate {languageName(from)} into {languageName(to)} on this device, a one-time download is needed.
          </p>
          <p class="question-detail">
            Download size: {state.downloadMb} MB (stays on your device and works offline afterwards). It uses about {state.memoryMb} MB of memory while
            translating.
          </p>
          <div class="modal-actions">
            <button type="button" class="btn-primary" onClick={() => void go(sentence, true)}>
              Download and translate
            </button>
            <button type="button" class="btn-secondary" onClick={() => setState({ kind: 'link' })}>
              No thanks
            </button>
          </div>
        </>
      )}
      {state.kind === 'done' && (
        <p class="sentence-translation-text" lang={to} dir="auto">
          {state.text}
        </p>
      )}
      {state.kind === 'failed' && sentence && (
        <p class="hint" role="status">
          {state.message}{' '}
          <button type="button" class="word-fix-toggle" onClick={() => void go(sentence, true)}>
            Try again
          </button>{' '}
          <a href={translationLink(sentence.text, from, to)} target="_blank" rel="noopener noreferrer">
            Open the {noun} in Google Translate
          </a>
        </p>
      )}
      {state.kind === 'link' && sentence && (
        <p class="hint">
          This browser cannot translate {languageName(from)} here.{' '}
          <a href={translationLink(sentence.text, from, to)} target="_blank" rel="noopener noreferrer">
            Open the {noun} in Google Translate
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
