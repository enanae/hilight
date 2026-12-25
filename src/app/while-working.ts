/**
 * The one way a button starts work that takes a moment (Ane, 25 Dec 2026: "ensure all button keypress or click actions
 * are immediately responsive"). The button keeps its pressed look from the press until the work is over (aria-busy,
 * native-touch.css), so the reader sees at once that the press was taken, also while a save, a file or the network is
 * slow. Work that ends at once shows nothing extra. tests/guards/answers-at-once.test.ts asks for it on every button.
 */
import { afterFrame } from '../browser-turns';

type PressEvent = { currentTarget: EventTarget | null };

/** How many of its presses each button is still working on. */
const working = new WeakMap<Element, number>();

/**
 * Keep the button's pressed look until the function returned is called. A button drawn anew meanwhile (Try again that
 * became Cancel) is another button to the reader, though the page kept the same element for it: the look ends there.
 */
function keepPressed(button: Element): () => void {
  working.set(button, (working.get(button) ?? 0) + 1);
  button.setAttribute('aria-busy', 'true');
  const drawnAnew = new MutationObserver(() => end());
  drawnAnew.observe(button, { childList: true, characterData: true, subtree: true });
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    drawnAnew.disconnect();
    const left = (working.get(button) ?? 1) - 1;
    working.set(button, left);
    if (left === 0) button.removeAttribute('aria-busy');
  };
  return end;
}

/** An onClick that does `work` and keeps the button's pressed look until it is over. */
export function whileWorking<E extends PressEvent>(work: (event: E) => unknown): (event: E) => void {
  return (event) => {
    const doing = work(event);
    const button = event.currentTarget;
    if (!(doing instanceof Promise) || !(button instanceof Element)) return;
    // finally() hands on a failure, so it is still reported as any other (async-errors.ts).
    void doing.finally(keepPressed(button));
  };
}

/**
 * An onClick for work that keeps the whole page busy (Split goes through the chapter again): the button is drawn pressed
 * first, one frame, and the work begins after that. Otherwise the screen stands still until the work is over. A second
 * press before the work is over does nothing.
 */
export function pressedFirst(work: () => unknown): (event: PressEvent) => void {
  const start = whileWorking(async () => {
    await afterFrame();
    await work();
  });
  return (event) => {
    const button = event.currentTarget;
    if (button instanceof Element && (working.get(button) ?? 0) > 0) return;
    start(event);
  };
}
