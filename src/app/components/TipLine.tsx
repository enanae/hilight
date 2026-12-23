import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { reader } from '../book-reader';
import { languagePackLoading, modal, toasts } from '../state';
import { slipCovered, tipInSlip } from '../slip';
import { closeTip, forwardKeyArrow, nextWordButton, shownTip, type TipDemo } from '../tips';
import { MessageLine } from './MessageLine';

/** The space between the tip and the panel it sits above. */
const GAP = 0;

/**
 * The tip (tips.ts, round A story MA8), right after the reader did something the long way: a small looping drawing of
 * the shorter way, the text and ×. It sits just above the open panel on a phone, or above the bottom bar when no panel
 * is open there (in the slip, slip.ts), and goes with × or the reader's next step. No word is outlined.
 */
export function TipLine() {
  const shown = shownTip.value;
  const visible = shown !== null && reader.book.value !== null && !languagePackLoading.value && modal.value === null && !slipCovered.value && !toasts.value.some((toast) => toast.kind === 'error');
  const element = useRef<HTMLDivElement>(null);
  // Over a phone's panel, its bottom edge just above the panel's top; else in the slip, above the bottom bar.
  const [above, setAbove] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!visible) return;
    const place = () => {
      const sheet = document.querySelector<HTMLElement>('.hl-popup-sheet');
      setAbove(sheet ? Math.round(window.innerHeight - sheet.getBoundingClientRect().top + GAP) : null);
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    const sheet = document.querySelector('.hl-popup-sheet');
    if (sheet) observer?.observe(sheet);
    window.addEventListener('resize', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
    };
  });
  const inSlip = visible && above === null;
  useEffect(() => {
    tipInSlip.value = inSlip;
    return () => void (tipInSlip.value = false);
  }, [inSlip]);
  if (!visible) return null;
  return (
    <div ref={element} class={`slip-tip${above === null ? '' : ' slip-tip-over-panel'}`} role="note" style={above === null ? undefined : { bottom: `${above}px` }}>
      <MessageLine
        kind="tip"
        text={shown.tip.text}
        tipMark={<TipDemoDrawing demo={shown.tip.demo} />}
        action={shown.tip.action && { label: shown.tip.action.label, run: () => (shown.tip.action!.run(), closeTip()) }}
        closeLabel="Close tip"
        onClose={() => closeTip()}
      />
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
  if (demo === 'key') return <kbd class="tip-demo tip-demo-key" aria-hidden="true">{forwardKeyArrow()}</kbd>;
  if (demo === 'arrows') return <span class="tip-demo tip-demo-key tip-demo-arrow" aria-hidden="true">{nextWordButton()}</span>;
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
