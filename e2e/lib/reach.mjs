/**
 * Where each control on the page sits, for an ergonomics check of how a hand reaches it (Ane, 9 Dec 2026: "the next and
 * back buttons at the bottom give an awkward hand position if held for long"). One look at the page as it stands, that
 * lists every visible control a reader can press: its name, its box in CSS pixels and the box the finger can hit.
 *
 * The hit box is the control's own box grown by any ::before / ::after that widens it (the Practice bar's hit areas),
 * clipped to the screen. Controls covered by something else at their centre are left out: the reader cannot press them.
 *
 * Used by e2e/screens.mjs --reach (writes reach.json beside the pictures) and tools/reach-report.mjs, which scores each
 * control against a model of the thumb (tools/thumb-model.mjs).
 */

/** Runs in the page. Returns [{ name, kind, box: {x,y,w,h}, hit: {x,y,w,h} }]. */
export function controlsOnScreen() {
  // Inside the function: it runs in the page, where nothing of this module is in scope.
  const CONTROLS = 'button, a[href], [role="button"], [role="tab"], [role="radio"], [role="menuitem"], input, select, textarea, summary, label[for], label:has(> input[type="radio"])';
  const vw = innerWidth;
  const vh = innerHeight;
  const out = [];
  const nameOf = (el) =>
    (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('placeholder') || el.tagName)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48);
  const pseudoGrowth = (el, which) => {
    const s = getComputedStyle(el, which);
    if (!s || s.content === 'none' || s.content === 'normal' || s.position !== 'absolute') return null;
    const px = (v) => (v.endsWith('px') ? parseFloat(v) : 0);
    return { top: -px(s.top), right: -px(s.right), bottom: -px(s.bottom), left: -px(s.left) };
  };
  // The book's own pages stand in a shadow root, which document.querySelectorAll does not look into.
  const withShadows = (root) => [root, ...[...root.querySelectorAll('*')].flatMap((el) => (el.shadowRoot ? withShadows(el.shadowRoot) : []))];
  for (const el of withShadows(document).flatMap((root) => [...root.querySelectorAll(CONTROLS)])) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || Number(s.opacity) === 0 || s.pointerEvents === 'none') continue;
    const cx = Math.min(vw - 1, Math.max(0, r.left + r.width / 2));
    const cy = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
    const atCentre = el.getRootNode().elementFromPoint(cx, cy);
    if (!atCentre || !(atCentre === el || el.contains(atCentre) || atCentre.contains(el))) continue;
    let hit = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (const which of ['::before', '::after']) {
      const g = pseudoGrowth(el, which);
      if (!g) continue;
      hit = {
        left: Math.min(hit.left, r.left - Math.max(0, g.left)),
        top: Math.min(hit.top, r.top - Math.max(0, g.top)),
        right: Math.max(hit.right, r.right + Math.max(0, g.right)),
        bottom: Math.max(hit.bottom, r.bottom + Math.max(0, g.bottom)),
      };
    }
    hit = { left: Math.max(0, hit.left), top: Math.max(0, hit.top), right: Math.min(vw, hit.right), bottom: Math.min(vh, hit.bottom) };
    const round = (v) => Math.round(v * 10) / 10;
    out.push({
      name: nameOf(el),
      kind: el.getAttribute('role') || el.tagName.toLowerCase(),
      box: { x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height) },
      hit: { x: round(hit.left), y: round(hit.top), w: round(hit.right - hit.left), h: round(hit.bottom - hit.top) },
    });
  }
  return { viewport: { width: vw, height: vh }, controls: out };
}

/** The controls on the page, as `controlsOnScreen` finds them. */
export async function controlsOnPage(page) {
  return page.evaluate(controlsOnScreen);
}
