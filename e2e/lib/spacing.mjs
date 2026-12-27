/**
 * The space a reader sees above the last button of a panel, sheet or page (its Close, or the step back that stands in
 * Close's row): style guide part 4, "Spacing". Measured from what is drawn, not from the style sheets, because the space
 * is often made of several parts: one row's bottom padding, the next row's top padding, and a margin between them.
 */

/** What is above a last button that is alone in its bar. */
export const THE_BARS_EDGE = "the bar's edge";

/** Runs in the page: one entry for each last button on screen, with what is above it and how far away. */
function spaceAboveLastButtons(THE_BARS_EDGE) {
  const visible = (element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && element.getClientRects().length > 0;
  const boxOf = (element) => element.getBoundingClientRect();
  const nameOf = (element) => (element.getAttribute?.('aria-label') || element.textContent || element.className?.baseVal || element.className || element.localName).replace(/\s+/g, ' ').trim().slice(0, 40);

  /* Close and the step back in every kind of frame. The footline's Close is part of the reading screen's bottom bar. */
  const LAST_BUTTONS = '.frame-last > .btn, .panel-nav-close, .vt-word-last .frame-back, .vt-review-last .btn';
  const CONTROLS = 'button, a[href], input, select, textarea, [role="tab"], .joined-row, .level-band-row';

  const root = document;
  const popupRoot = window.__e2e?.popup?.()?.getRootNode?.();
  const roots = popupRoot && popupRoot !== document ? [root, popupRoot] : [root];

  /* A panel's body goes on behind the bar at its foot: what counts from there is the edge of the bar, whatever the body
     holds and however far it is scrolled. Where the body has a bar of its own pinned at its foot (Practice's answers,
     Sort's), that bar's buttons are what stands above Close. */
  const BODIES = '.frame-body, .toc-list, .vocab-scroll, .vt-word-page, .hl-popup-body, .what-changed-rows';
  const PINNED_BARS = '.practice-actions, .sort-band';
  const bodyOf = (element) => (element.closest(PINNED_BARS) ? null : element.closest(BODIES));
  const endsInItsOwnBar = (body) => [...body.querySelectorAll(PINNED_BARS)].some(visible);

  /** What a reader sees as separate things in a frame: controls whole, and text and pictures outside them. */
  const thingsIn = (frame) => {
    const things = [];
    for (const element of frame.querySelectorAll('*')) {
      if (!visible(element) || element.parentElement?.closest(CONTROLS)) continue;
      if (element.matches(CONTROLS) || element.localName === 'svg' || element.localName === 'img') {
        things.push({ element, rect: boxOf(element) });
        continue;
      }
      for (const node of element.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || node.textContent.trim() === '') continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) things.push({ element, rect });
      }
    }
    return things.filter(({ rect }) => rect.width > 1 && rect.height > 1);
  };

  const found = [];
  for (const each of roots) {
    for (const button of each.querySelectorAll(LAST_BUTTONS)) {
      if (!visible(button)) continue;
      const frame = button.closest('.frame, .modal, .frame-sheet, .hl-popup, .vocab-panel, .toc-panel, .vt-word') ?? button.parentElement;
      const own = boxOf(button);
      let nearest = null;
      for (const thing of thingsIn(frame)) {
        if (button.contains(thing.element) || thing.element.contains(button)) continue;
        const body = bodyOf(thing.element);
        if (body && (body.contains(button) || endsInItsOwnBar(body))) continue;
        const bottom = body ? boxOf(body).bottom : thing.rect.bottom;
        const across = Math.min(thing.rect.right, own.right) - Math.max(thing.rect.left, own.left);
        if (across <= 0 || bottom > own.top + 1 || thing.rect.top > own.top) continue;
        if (!nearest || bottom > nearest.bottom) nearest = { bottom, element: thing.element, body };
      }
      if (nearest === null) continue;
      found.push({
        button: nameOf(button),
        above: nearest.body ? THE_BARS_EDGE : nameOf(nearest.element),
        gap: Math.round((own.top - nearest.bottom) * 10) / 10,
        below: Math.round((window.innerHeight - own.bottom) * 10) / 10,
      });
    }
  }
  return found;
}

/** The space above each last button on screen. */
export const lastButtonSpaces = (page) => page.evaluate(spaceAboveLastButtons, THE_BARS_EDGE);
