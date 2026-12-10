/**
 * Content that does not fit its space, and space that does not fit its content (Ane, 8 Dec 2026: "the content doesn't look
 * the right size for the place or vice versa"). One look at the page as it stands, outside the book's own text, that
 * names each place where:
 *
 * - cut:       text is cut short by its own box, with or without an ellipsis ("while col…" in a circle).
 * - clipped:   text runs past the edge of a box further out that hides what is past its edge.
 * - spills:    text runs out of the box drawn around it (a chip, a circle, a button) and shows outside it.
 * - offscreen: text runs past the side of the screen, with nothing there to scroll it into view.
 * - cramped:   content scrolls inside a box less than half the screen tall, while the sheet it sits in could be taller.
 * - empty:     a sheet or card is much taller than what is in it, so a band of nothing sits under its content.
 * - shifted:   a box that hides what is past its edge has been scrolled anyway (scrollIntoView, focus, find in page),
 *              so its content stands out of place: half a page with nothing under it. Such a box wants overflow: clip.
 * - underbar:  text, a control or a bar reaches the edge of a box that scrolls down, where the phone draws its thin
 *              scroll bar over the content (iOS: about 3 px wide, 3 px in from the edge; Ane, 10 Dec). The scroller
 *              should keep the page's side margin inside itself, so the bar runs in the margin.
 *
 * A cut that is on purpose (a definition kept to two lines, a long title on one line) is still listed, marked
 * `onPurpose`, so the report can tell the reader's question "is all of it there?" from a layout mistake. An ellipsis
 * on a button's or tab's name, or on anything shorter than 16 letters (a word, "Chapter 3 of 12"), is never on purpose.
 *
 * A box marked data-fit="whole-or-none" shows each of its pieces whole or not at all (the name after "Undo" wraps onto
 * a line that does not show): what it leaves out is not counted.
 *
 * Used by e2e/fit.e2e.mjs (the guard) and by e2e/screens.mjs --fit (the whole-app report, tools/fit-report.mjs).
 */

/** The kinds, in the words the report uses. */
export const FIT_KINDS = {
  cut: 'Text cut short by its own box',
  clipped: 'Text hidden past the edge of a box around it',
  spills: 'Text running out of the box drawn around it',
  offscreen: 'Text running off the side of the screen',
  cramped: 'Content scrolling in a small box while the sheet has room to grow',
  empty: 'A sheet much taller than its content',
  shifted: 'A box that should not scroll, scrolled by the browser (its content moved out of place)',
  underbar: 'Content under the scroll bar, at the edge of a box that scrolls',
};

/** The strip at a scroller's edge where an overlay scroll bar is drawn (iOS: about 3 px wide, 3 px in from the edge). */
export const SCROLL_BAR_ROOM = 6;

/** Measure the page as it stands. `within`: only look inside these elements (a CSS selector). */
export const fitProblems = (page, { within = null } = {}) => page.evaluate(probe, { within, ROOM: SCROLL_BAR_ROOM, ANY: Boolean(process.env.FIT_ANY_SCROLLER) });

/** Runs in the page. Kept to one function so page.evaluate can send it whole. */
function probe({ within, ROOM, ANY }) {
  const found = [];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const TOLERANCE = 1.5;
  const styleOf = new Map();
  const css = (el) => {
    let s = styleOf.get(el);
    if (!s) styleOf.set(el, (s = getComputedStyle(el)));
    return s;
  };
  const parentOf = (el) => el.parentElement ?? (el.parentNode instanceof ShadowRoot ? el.parentNode.host : null);
  const ancestors = function* (el) {
    for (let a = parentOf(el); a && a !== document.documentElement; a = parentOf(a)) yield a;
  };
  /** A short name for where an element is: its tag and first two classes, two levels up. */
  const where = (el) => {
    const part = (e) => {
      const classes = [...e.classList].filter((c) => !/^(open|is-|has-)/.test(c)).slice(0, 2);
      return e.id ? `#${e.id}` : `${e.tagName.toLowerCase()}${classes.map((c) => `.${c}`).join('')}`;
    };
    const parts = [part(el)];
    let a = parentOf(el);
    for (let i = 0; i < 2 && a && a !== document.body; i++, a = parentOf(a)) parts.unshift(part(a));
    return parts.join(' > ');
  };
  const snippet = (text) => text.trim().replace(/\s+/g, ' ').slice(0, 48);
  const shown = (el) => {
    const s = css(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const hiddenUp = (el) => {
    for (let a = el; a; a = parentOf(a)) {
      if (a.hidden || a.hasAttribute?.('inert')) return true;
      const s = css(a);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return true;
      // A line kept for screen readers only (clipped to a pixel).
      if (s.clipPath !== 'none' || (s.clip && s.clip !== 'auto')) return true;
    }
    return false;
  };
  /** The book's own running text pages by design (columns, pages); it is checked by the reading tests, not here. */
  const inBook = (el) => {
    for (let a = el; a; a = parentOf(a)) {
      if (a.classList?.contains('book-content')) return true;
    }
    return false;
  };
  const scrolls = (s, axis) => /(auto|scroll)/.test(axis === 'x' ? s.overflowX : s.overflowY);
  const hides = (s, axis) => /(hidden|clip)/.test(axis === 'x' ? s.overflowX : s.overflowY);
  const drawsBox = (s) =>
    (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') ||
    s.backgroundImage !== 'none' ||
    ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(s[`border${side}Width`]) > 0 && s[`border${side}Style`] !== 'none');
  const add = (kind, el, text, detail, extra = {}) => found.push({ kind, where: where(el), text: snippet(text), detail, ...extra });

  // Every element, shadow roots included (the chapter end and the book's own parts live in one).
  const roots = within ? [...document.querySelectorAll(within)] : [document.body];
  const elements = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll('*')) {
      elements.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  for (const r of roots) {
    elements.push(r);
    walk(r);
  }
  /** Whether a scroller stands between an element and a box further out: past the box's edge it is only scrolled away. */
  const behindScroller = (el, outer) => {
    for (let a = el; a && a !== outer; a = parentOf(a)) if (scrolls(css(a), 'x') || scrolls(css(a), 'y')) return true;
    return false;
  };
  /** Wholly outside the screen: moved there on purpose (a panel slid away, a line kept for measuring). */
  const offScreen = (b) => b.right <= 0 || b.left >= vw || b.bottom <= 0 || b.top >= vh;
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join('');

  // ── 1. Cut short by its own box ────────────────────────────────────────
  for (const el of elements) {
    if (el instanceof SVGElement || inBook(el) || !shown(el) || hiddenUp(el)) continue;
    const s = css(el);
    const clamp = s.webkitLineClamp && s.webkitLineClamp !== 'none';
    const ellipsis = s.textOverflow === 'ellipsis';
    const text = el.textContent ?? '';
    if (!text.trim()) continue;
    // Inputs show what is typed, which may run long on purpose.
    if (el.matches('input, textarea, select, [data-fit="whole-or-none"]')) continue;
    const sideways = hides(s, 'x') && !scrolls(s, 'x') && el.scrollWidth > el.clientWidth + TOLERANCE;
    // Downwards only where text wraps: a one-line box is taller inside than out by its letters' descenders alone.
    const wraps = s.whiteSpace !== 'nowrap' && s.whiteSpace !== 'pre';
    const downwards = (clamp || (hides(s, 'y') && wraps)) && !scrolls(s, 'y') && el.scrollHeight > el.clientHeight + 3;
    if (!sideways && !downwards) continue;
    // A box that only holds other boxes, each checked on its own, is not itself the one that cuts, unless it has text of its own.
    if (!ownText(el).trim() && el.children.length > 0 && !ellipsis && !clamp) {
      // Find whether the overflow is text at all: the widest text inside past the edge.
      const box = el.getBoundingClientRect();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let past = null;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim() || hiddenUp(node.parentElement) || behindScroller(node.parentElement, el)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const b = range.getBoundingClientRect();
        if (b.width === 0 || offScreen(b)) continue;
        // Wholly past the edge is put there on purpose (a name wrapped onto a line that does not show, UndoButton.tsx).
        if (b.left >= box.right - 2 || b.right <= box.left + 2 || b.top >= box.bottom - 2 || b.bottom <= box.top + 2) continue;
        if (b.right > box.right + TOLERANCE || b.left < box.left - TOLERANCE || b.bottom > box.bottom + 2) {
          past = node.textContent;
          break;
        }
      }
      if (past === null) continue;
      add('clipped', el, past, `${Math.round(el.scrollWidth)}×${Math.round(el.scrollHeight)} of text in a ${el.clientWidth}×${el.clientHeight} box`);
      continue;
    }
    add('cut', el, text, sideways ? `needs ${el.scrollWidth} px across, has ${el.clientWidth}` : `needs ${el.scrollHeight} px down, has ${el.clientHeight}`, {
      // On purpose: lines kept to a number, or an ellipsis on long free text (a title, a sentence, a definition) that the
      // reader can open whole. Never on a control's name, nor on a short word or label: "Settin…" or "ta…" is broken.
      onPurpose: Boolean(clamp || (ellipsis && !el.closest('button, [role="tab"], [role="button"], label') && text.trim().length >= 16)),
      how: clamp ? `kept to ${s.webkitLineClamp} lines` : ellipsis ? 'ellipsis' : 'hidden',
    });
  }

  // ── 2. Text past an outer box's hidden edge, out of a drawn box, or off the screen ──
  const seen = new Set();
  for (const el of elements) {
    if (el instanceof SVGElement && !(el instanceof SVGTextElement)) continue;
    if (inBook(el) || !shown(el) || hiddenUp(el)) continue;
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const t = range.getBoundingClientRect();
      if (t.width === 0 || t.height === 0 || offScreen(t)) continue;
      const text = node.textContent;
      const drops = el.closest('[data-fit="whole-or-none"]');
      if (drops) {
        const d = drops.getBoundingClientRect();
        if (t.top >= d.bottom - 2 || t.left >= d.right - 2) continue;
      }
      let cutAbove = false;
      let drawn = null;
      let sidewaysScroller = false;
      for (const a of [el, ...ancestors(el)]) {
        const s = css(a);
        if (a === el.ownerDocument.body) break;
        const r = a.getBoundingClientRect();
        if (scrolls(s, 'x') || scrolls(s, 'y')) {
          if (scrolls(s, 'x')) sidewaysScroller = true;
          // Past a scroller's edge is only scrolled out of view; stop looking further out.
          break;
        }
        if (a !== el && (hides(s, 'x') || hides(s, 'y'))) {
          const pastX = hides(s, 'x') && (t.right > r.right + TOLERANCE || t.left < r.left - TOLERANCE);
          const pastY = hides(s, 'y') && (t.bottom > r.bottom + 3 || t.top < r.top - 3);
          // Only when some of the text still shows: a line wholly out of view is moved there on purpose (a sliding panel).
          const overlaps = t.right > r.left + 2 && t.left < r.right - 2 && t.bottom > r.top + 2 && t.top < r.bottom - 2;
          if ((pastX || pastY) && overlaps && !seen.has(a)) {
            seen.add(a);
            add('clipped', a, text, `text ${Math.round(t.left)}–${Math.round(t.right)} × ${Math.round(t.top)}–${Math.round(t.bottom)} in a box ${Math.round(r.left)}–${Math.round(r.right)} × ${Math.round(r.top)}–${Math.round(r.bottom)}`);
          }
        }
        // A box trimmed to its letters (text-box) is drawn tighter than the font's line on purpose; the logo's "Hi" wears
        // a marker stroke across its lower part, as a highlighter draws.
        const loose = s.display === 'inline' || (s.textBoxTrim && s.textBoxTrim !== 'none') || a.matches('.hi-mark');
        if (!drawn && !cutAbove && drawsBox(s) && r.width < vw - 2) drawn = { a, r, inline: loose };
        // Past a box that hides or clamps, the text is cut there (listed above), not spilling further out.
        if (hides(s, 'x') || hides(s, 'y') || (s.webkitLineClamp && s.webkitLineClamp !== 'none')) cutAbove = true;
        if (s.position === 'fixed') break;
      }
      if (drawn) {
        const { a, r, inline } = drawn;
        const outX = Math.max(r.left - t.left, t.right - r.right);
        // An inline mark (a highlight, a blank to fill) is drawn lower than its letters on purpose.
        const outY = inline ? 0 : Math.max(r.top - t.top, t.bottom - r.bottom);
        if ((outX > TOLERANCE || outY > 5) && !seen.has(a)) {
          seen.add(a);
          add('spills', a, text, `text ${Math.round(t.width)}×${Math.round(t.height)} runs ${Math.round(Math.max(outX, outY))} px out of a ${Math.round(r.width)}×${Math.round(r.height)} box`);
        }
      }
      if (!sidewaysScroller && !cutAbove && (t.right > vw + TOLERANCE || t.left < -TOLERANCE) && t.right > 0 && t.left < vw && !seen.has(el)) {
        seen.add(el);
        add('offscreen', el, text, `text ${Math.round(t.left)}–${Math.round(t.right)} on a ${vw} px screen`);
      }
    }
  }

  // ── 3. A box that hides its overflow, scrolled anyway ──
  for (const el of elements) {
    if (inBook(el) || !shown(el) || hiddenUp(el)) continue;
    const s = css(el);
    if (scrolls(s, 'x') || scrolls(s, 'y')) continue;
    if ((s.overflowX === 'hidden' || s.overflowY === 'hidden') && (el.scrollTop > 1 || Math.abs(el.scrollLeft) > 1))
      add('shifted', el, el.textContent ?? '', `scrolled ${Math.round(el.scrollLeft)} px across and ${Math.round(el.scrollTop)} px down`);
  }

  // ── 3b. Content under an overlay scroll bar ──
  const BAR = ROOM;
  for (const el of elements) {
    if (inBook(el) || !shown(el) || hiddenUp(el) || el.closest?.('.epub-scroller')) continue;
    const s = css(el);
    // Also a box that would scroll with more in it (a longer list, a larger text size): its edge is the same.
    if (!scrolls(s, 'y') || (!ANY && el.scrollHeight <= el.clientHeight + 8)) continue;
    // A row that scrolls sideways (the shelf) has no bar down its side.
    if (el.scrollWidth > el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) continue;
    const r = el.getBoundingClientRect();
    const rtl = s.direction === 'rtl';
    // The bar's strip, on the screen; the edge of the screen itself has no room past it either.
    const stripFrom = rtl ? r.left : r.right - BAR;
    const stripTo = rtl ? r.left + BAR : r.right;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      let b;
      let text;
      if (node.nodeType === Node.TEXT_NODE) {
        if (!node.textContent.trim() || hiddenUp(node.parentElement) || inBook(node.parentElement)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        b = range.getBoundingClientRect();
        text = node.textContent;
      } else {
        const ns = css(node);
        const control = node.matches('button, input, select, textarea, [role="button"], [role="progressbar"], meter, progress');
        const bar = drawsBox(ns) && node.getBoundingClientRect().height <= 40;
        if ((!control && !bar) || !shown(node) || hiddenUp(node) || inBook(node)) continue;
        // A scroller further in keeps its own edge.
        if (node !== el && (scrolls(ns, 'x') || scrolls(ns, 'y'))) continue;
        b = node.getBoundingClientRect();
        // A row or band from edge to edge (a menu's rows, a sticky heading) runs under the bar as a list's rows do on
        // the phone; only its text, checked on its own, must keep clear.
        if (b.left <= r.left + 1 && b.right >= r.right - 1) continue;
        text = node.textContent || node.getAttribute('aria-label') || `<${node.tagName.toLowerCase()}>`;
      }
      if (b.width === 0 || b.height === 0 || b.bottom <= r.top || b.top >= r.bottom) continue;
      // Inside a scroller further in (a row of chips), it is that box's edge that counts.
      let inner = false;
      for (let up = node.parentElement; up && up !== el; up = parentOf(up)) if (scrolls(css(up), 'x') || scrolls(css(up), 'y')) inner = true;
      if (inner) continue;
      if (b.right > stripFrom + 0.5 && b.left < stripTo - 0.5) {
        add('underbar', el, text, `${where(node.nodeType === Node.TEXT_NODE ? node.parentElement : node)} ${rtl ? `starts ${Math.round(b.left - r.left)}` : `ends ${Math.round(r.right - b.right)}`} px from the edge of a scrolling ${Math.round(r.width)}×${Math.round(r.height)} box; the scroll bar takes ${BAR} px`);
        break;
      }
    }
  }

  // ── 4. Sheets: content scrolling in a small box, or much taller than their content ──
  const isSheet = (el) => {
    const s = css(el);
    if (s.position !== 'fixed' && s.position !== 'absolute') return false;
    if (!drawsBox(s)) return false;
    const r = el.getBoundingClientRect();
    return r.width >= Math.min(260, vw * 0.6) && r.height >= 120 && r.height < vh * 0.98 + 1;
  };
  const sheetOf = (el) => {
    for (const a of ancestors(el)) if (isSheet(a)) return a;
    return null;
  };
  for (const el of elements) {
    if (inBook(el) || !shown(el) || hiddenUp(el) || el.closest?.('.epub-scroller')) continue;
    const s = css(el);
    if (!scrolls(s, 'y') || el.scrollHeight <= el.clientHeight + 8) continue;
    // A window onto the book (Settings' sample of the page) shows a piece of it on purpose.
    if (el.matches('.book-card-text')) continue;
    const r = el.getBoundingClientRect();
    if (r.height >= vh * 0.5) continue;
    const sheet = sheetOf(el);
    const sheetRect = sheet?.getBoundingClientRect();
    // Room the sheet could still grow into: from the top of the screen (under its blur band) to its top.
    const room = sheetRect ? Math.max(0, sheetRect.top - 48) : 0;
    const hidden = el.scrollHeight - el.clientHeight;
    if (sheet && room < 40) continue;
    add('cramped', el, el.textContent ?? '', `${el.scrollHeight} px of content in a ${el.clientHeight} px box (${hidden} px out of view)${sheet ? `; its sheet could grow ${Math.round(room)} px` : ''}`);
  }
  for (const el of elements) {
    if (inBook(el) || !shown(el) || hiddenUp(el) || !isSheet(el)) continue;
    const r = el.getBoundingClientRect();
    // A full-height column (a place on a laptop) is a page, not a sheet sized to its content.
    if (r.height < vh * 0.3 || r.height > vh * 0.85) continue;
    // The lowest visible text or control inside, as drawn (scrolled-out parts left out).
    let bottom = r.top;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      let b;
      if (node.nodeType === Node.TEXT_NODE) {
        if (!node.textContent.trim() || hiddenUp(node.parentElement)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        b = range.getBoundingClientRect();
      } else if (node.matches('button, input, select, textarea, svg, img, canvas, [role="button"], hr')) {
        if (!shown(node) || hiddenUp(node)) continue;
        b = node.getBoundingClientRect();
      } else continue;
      if (b.height === 0 || b.top >= r.bottom || b.bottom <= r.top) continue;
      bottom = Math.max(bottom, Math.min(b.bottom, r.bottom));
    }
    const empty = r.bottom - bottom;
    // A safe band at the foot (iPhone's home bar) and the sheet's own padding are not empty space.
    if (empty > Math.max(140, r.height * 0.33)) add('empty', el, el.textContent ?? '', `${Math.round(empty)} px of nothing under the content of a ${Math.round(r.height)} px sheet`);
  }
  return found;
}
