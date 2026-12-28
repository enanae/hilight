/**
 * Whether the press going on now closed the word panel. The panel closes as the press begins (or as a finger lifts), and
 * the page hears of the press only after that, as a click: beside the text it turned the page too, or went to the next
 * chapter, and readers who only wanted the panel gone lost their place (simulated readers, 27 Dec 2026).
 */
let closedPanel = false;

/** The press closed the panel: it does nothing else, until the next press begins. */
export function notePressClosedPanel(): void {
  closedPanel = true;
  window.addEventListener('pointerdown', () => void (closedPanel = false), { capture: true, once: true });
}

export const pressClosedPanel = (): boolean => closedPanel;
