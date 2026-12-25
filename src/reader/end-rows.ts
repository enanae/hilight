/** The buttons above and under the shown section's text (its lead box, its end), and scrolling down to an end after a word. */
import { scrollAxis, smoothScroll } from './axis';
import { partEndAfter } from './parts';
import { isOnScreen } from './screen-words';

/** The room, in px, kept between the screen's top and a word scrolled up towards the end after it (scrollToEndAfter). */
const ROOM_ABOVE_WORD = 48;
const PRESSABLE = 'button, a[href]';

interface Options {
  shown: () => { scroller: HTMLElement; view: { content: HTMLElement }; end: HTMLElement; endOffer: { row: HTMLElement } | null } | null;
  vertical: () => boolean;
  /** The box above the first paragraph (lead-row.ts), while it is there. */
  leadHost: () => HTMLElement | null;
  /** Lay out the text before an element, so that its place is known. */
  layOutBefore: (element: HTMLElement) => void;
}

/** The buttons that can be pressed now: shown and not greyed out; with `onScreen`, only those in the scroller's view. */
function pressable(buttons: HTMLElement[], scroller: HTMLElement, onScreen: boolean): HTMLElement[] {
  return buttons.filter((button) => !(button as HTMLButtonElement).disabled && button.getClientRects().length > 0 && (!onScreen || isOnScreen(scroller, button)));
}

export function createEndRows({ shown, vertical, leadHost, layOutBefore }: Options) {
  return {
    leadControls(onScreen = false): HTMLElement[] {
      const screen = shown();
      const host = leadHost();
      if (!screen || !host?.isConnected) return [];
      return pressable([...(host.shadowRoot?.querySelectorAll<HTMLElement>(PRESSABLE) ?? [])], screen.scroller, onScreen);
    },

    endControls(onScreen = false): HTMLElement[] {
      const screen = shown();
      if (!screen) return [];
      return pressable([...(screen.endOffer?.row.querySelectorAll<HTMLElement>(PRESSABLE) ?? []), screen.end], screen.scroller, onScreen);
    },

    scrollToEndAfter(from: HTMLElement): void {
      const screen = shown();
      if (!screen) return;
      const { scroller, view, endOffer } = screen;
      // The first part end after the word in the text, else the chapter's own end.
      const end = partEndAfter(view.content, from) ?? endOffer?.row ?? screen.end;
      layOutBefore(end);
      const along = (rect: DOMRect) => (vertical() ? -rect.right : rect.top);
      const screenStart = along(scroller.getBoundingClientRect());
      const toEnd = along(end.getBoundingClientRect()) - screenStart;
      const toWord = along(from.getBoundingClientRect()) - screenStart - ROOM_ABOVE_WORD;
      const by = Math.min(toEnd, toWord);
      if (by > 0) scrollAxis(vertical()).scrollBy(scroller, by, smoothScroll());
    },
  };
}
