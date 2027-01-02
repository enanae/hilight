/**
 * The handles on the text (src/phrases/end-handles.ts) for what is open: the
 * two ends of a phrase of the page whose sheet is open, or the one word whose
 * popup is open (launch plan B5 and B10). Dragging one moves that end; the
 * other end stays. While the handle moves only the outline follows it; when
 * it is let go, two words or more open as a phrase's sheet, and one word as
 * that word's popup. So a word grows into a phrase, and a phrase shrinks back
 * into a word, with the same gesture.
 */
import { effect, untracked } from '@preact/signals';
import { hideEndHandles, showEndHandles, type PhraseEnd } from '../phrases/end-handles';
import { markPhrase, phrase, phraseRange, shownPhrase, type Phrase } from './phrase-selection';
import { phraseStore, type SavedPhrase } from '../phrases/store';
import { statusId, takeOverSavedPhrase } from './components/PhraseSheet';
import { defineWord, openFinishedPhrase } from './open-word';
import { endOfFill, pressedWordSpan } from './pressed-word';
import { definition, language } from './state';
import { tipDone } from './tips';

/** The first and last words the handles stand at now, or null when nothing on the page is open. */
export function handleEnds(): { first: HTMLElement; last: HTMLElement } | null {
  const open = shownPhrase();
  if (open) {
    const first = open.words[0];
    const last = open.words.at(-1);
    return !open.saved && first && last && open.words.length >= 2 && first.isConnected ? { first, last } : null;
  }
  if (!definition.value) return null;
  const word = pressedWordSpan();
  return word ? { first: word, last: word } : null;
}

/** A drag under way: the end that stays, and the word the dragged end is on. */
let dragging: { fixed: HTMLElement; to: HTMLElement } | null = null;

function onDrag(end: PhraseEnd, word: HTMLElement): { first: HTMLElement; last: HTMLElement } | null {
  const ends = handleEnds();
  const fixed = dragging?.fixed ?? (ends && (end === 'start' ? ends.last : ends.first));
  if (!fixed) return null;
  dragging = { fixed, to: word };
  const { words } = phraseRange(fixed, word);
  // One word left: no outline, the word's own ring shows it.
  markPhrase(words.length >= 2 ? words : []);
  return { first: words[0]!, last: words.at(-1)! };
}

function onDrop(): void {
  const drag = dragging;
  dragging = null;
  if (!drag) return;
  tipDone('ends');
  const before = savedRowOf(shownPhrase());
  const next = openFinishedPhrase(drag.fixed, drag.to);
  if (next) {
    if (before) void takeOverSavedPhrase(before, next);
    return;
  }
  // Back to one word: its popup, unless it is open already.
  if (pressedWordSpan() !== drag.fixed || !definition.peek()) defineWord(drag.fixed);
  else showHandles();
}

/** The saved phrase an open phrase of the page shows, or null when it is not saved. */
function savedRowOf(open: Phrase | null): SavedPhrase | null {
  if (!open || open.saved) return null;
  const lang = language.peek();
  return phraseStore.get(lang, statusId(open, lang)) ?? null;
}

function showHandles(): void {
  // A drag under way keeps its handles; it shows the right ones when it is let go.
  if (dragging) return;
  const ends = handleEnds();
  // At one word they stand where its fill ends, which is after its particles.
  if (ends) showEndHandles(ends.first, (shownPhrase() ? null : endOfFill()) ?? ends.last, { onDrag, onDrop });
  else hideEndHandles();
}

/** Show the handles whenever a word or a phrase of the page opens, and take them away when it closes. Returns a function that stops. */
export function startEndHandles(): () => void {
  let frame = 0;
  const stop = effect(() => {
    void phrase.value;
    void definition.value;
    // Taken away at once; shown in the next frame's own layout. Placed now, the handles would lay the whole
    // chapter out in the middle of opening the word's panel, and again once the panel is drawn.
    if (!untracked(handleEnds)) {
      cancelAnimationFrame(frame);
      frame = 0;
      untracked(showHandles);
    } else if (typeof requestAnimationFrame !== 'function') untracked(showHandles);
    else
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        showHandles();
      });
  });
  return () => {
    cancelAnimationFrame(frame);
    stop();
  };
}
