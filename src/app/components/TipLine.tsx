import { useEffect, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { reader } from '../actions';
import { phrase } from '../../phrases/selection';
import { definition, languagePackLoading, modal, toasts } from '../state';
import { assumedSlipShown, slipAside, tipInSlip } from '../slip';
import { currentTip, turnTipsOff, type Tip, type TipDemo } from '../tips';
import { Icon } from './Icon';
import { sortFirstOffered } from '../sort-first';
import { beginnerSlipShown } from '../beginner-slip';

const TIP_WORD_CLASS = 'hl-tip-word';
/** Said after a tip that outlines a word to try it on. */
const TRY_IT = 'Try the outlined word.';
/** How long the page must be still after a scroll before another word is suggested. */
const SCROLL_SETTLE_MS = 300;

/**
 * The tip on the reading page (tips.ts), in the slip just above the footline (slip.ts, story Q10): a small looping
 * drawing of the gesture, the text and ×, which turns tips off. It waits while a definition, a phrase, a dialog or
 * anything over the page is open, so the next tip comes when the reader is back on the page. While it shows, one
 * unknown word near the middle of the screen pulses, as a place to try it.
 */
export function TipLine({ host, scroller }: { host: RefObject<HTMLElement | null>; scroller: RefObject<HTMLElement | null> }) {
  const tip = currentTip.value;
  // The block before page one asks first (SF4): the tip waits until it has gone.
  const shown = tip?.place === 'page' && !sortFirstOffered.value && !languagePackLoading.value && reader.book.value !== null && definition.value === null && phrase.value === null && modal.value === null && !slipAside.value && !assumedSlipShown.value && !beginnerSlipShown.value && !toasts.value.some((toast) => toast.kind === 'error');
  const suggestsWord = shown && tip.demo !== 'key';
  // A gesture tip waits while no word is in view (a cover picture, say), since there is nothing to try it on.
  const [wordInView, setWordInView] = useState(true);
  useEffect(() => (suggestsWord ? suggestWordWhileShown(host.current, scroller.current, setWordInView) : undefined), [suggestsWord, tip?.event]);
  const visible = shown && !(suggestsWord && !wordInView);
  useEffect(() => {
    tipInSlip.value = visible;
    return () => void (tipInSlip.value = false);
  }, [visible]);
  if (!visible) return null;
  return (
    <div class="slip slip-tip" role="note">
      <span class="slip-demo">
        <TipDemoDrawing demo={tip.demo} />
      </span>
      {/* The outline is the tip's own, and says so: alone it read as a stray focus box (study T1). It goes with the tip. */}
      <p class="slip-text">{suggestsWord ? `${tip.text} ${TRY_IT}` : tip.text}</p>
      <button type="button" class="slip-close" aria-label="No more tips" title="No more tips. You can turn them back on in Help." onClick={turnTipsOff}>
        <Icon name="close" size={20} />
      </button>
    </div>
  );
}

/** The tip inside a phrase's sheet (the ends tip), under the translation. */
export function PhraseTip({ tip }: { tip: Tip }) {
  return (
    <div class="tip-line tip-in-sheet" role="note">
      <TipDemoDrawing demo={tip.demo} />
      <p class="tip-text">{tip.text}</p>
    </div>
  );
}

/**
 * A small looping drawing of the gesture: a line of three words, the middle
 * one the word acted on, and a fingertip (or a mouse pointer) doing it. The
 * motion is in style.css (.tip-demo-*); it stands still for readers who asked
 * for less motion. Hidden from screen readers: the text says it all.
 */
export function TipDemoDrawing({ demo }: { demo: TipDemo }) {
  if (demo === 'key') return <kbd class="tip-demo tip-demo-key" aria-hidden="true">→</kbd>;
  if (demo === 'arrows') return <span class="tip-demo tip-demo-key tip-demo-arrow" aria-hidden="true">›</span>;
  const mouse = demo === 'click' || demo === 'right-click' || demo === 'drag';
  return (
    <svg class={`tip-demo tip-demo-${demo}`} viewBox="0 0 48 32" width="48" height="32" aria-hidden="true">
      <rect class="tip-demo-word" x="2" y="20" width="10" height="4" rx="2" />
      <rect class="tip-demo-word tip-demo-target" x="15" y="20" width="14" height="4" rx="2" />
      <rect class="tip-demo-word" x="32" y="20" width="12" height="4" rx="2" />
      <rect class="tip-demo-span" x="14" y="18" width="16" height="8" rx="3" />
      <rect class="tip-demo-menu" x="10" y="3" width="24" height="9" rx="3" />
      {mouse ? <path class="tip-demo-pointer" d="M22 19 l0 11 l3 -3 l2 5 l2 -1 l-2 -5 l4 0 z" /> : <circle class="tip-demo-finger" cx="22" cy="22" r="5" />}
    </svg>
  );
}

/** Outline a word to try the tip on until the returned function is called, choosing again after each scroll or change of text; `onFound` says whether one is in view. */
function suggestWordWhileShown(host: HTMLElement | null, scroller: HTMLElement | null, onFound: (found: boolean) => void): () => void {
  const root = host?.shadowRoot;
  if (!root || !scroller) return () => undefined;
  let word: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const choose = () => {
    word?.classList.remove(TIP_WORD_CLASS);
    word = wordToTry(root, scroller.getBoundingClientRect());
    word?.classList.add(TIP_WORD_CLASS);
    onFound(word !== null);
  };
  const onScroll = () => {
    clearTimeout(timer);
    timer = setTimeout(choose, SCROLL_SETTLE_MS);
  };
  choose();
  scroller.addEventListener('scroll', onScroll, { passive: true });
  // A new chapter (or the text after a cover picture) arrives without a scroll.
  const textChanges = new MutationObserver(onScroll);
  textChanges.observe(root, { childList: true, subtree: true });
  return () => {
    clearTimeout(timer);
    textChanges.disconnect();
    scroller.removeEventListener('scroll', onScroll);
    word?.classList.remove(TIP_WORD_CLASS);
  };
}

/** A word too small to aim at: under three letters, or empty in a script written without spaces. */
function tooShortToTry(text: string): boolean {
  const letters = [...text.trim()].length;
  return /[\u3040-\u9fff\uac00-\ud7af]/.test(text) ? letters < 1 : letters < 3;
}

/** The unknown word of three letters or more nearest the middle of what is on screen (any word when none is unknown), or null. */
function wordToTry(root: ShadowRoot, view: DOMRect): HTMLElement | null {
  const middle = { x: view.left + view.width / 2, y: view.top + view.height / 2 };
  let best: { span: HTMLElement; distance: number; unknown: boolean } | null = null;
  for (const span of root.querySelectorAll<HTMLElement>('.hl-word:not([data-name]):not([data-grammar]):not([data-cont])')) {
    const box = span.getBoundingClientRect();
    if (box.top < view.top || box.bottom > view.bottom || box.left < view.left || box.right > view.right) continue;
    if (tooShortToTry(span.textContent ?? '')) continue;
    const unknown = span.dataset.level === '0';
    const distance = Math.hypot(box.left + box.width / 2 - middle.x, box.top + box.height / 2 - middle.y);
    if (!best || (unknown && !best.unknown) || (unknown === best.unknown && distance < best.distance)) best = { span, distance, unknown };
  }
  return best?.span ?? null;
}
