/** Where things begin from the start edge of the panel that is on top: the first text of each row, text after an icon, cards, and the title. */
function edgesInPage() {
  const visible = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getClientRects().length > 0;
  const popup = window.__e2e?.popup?.();
  const open = [...document.querySelectorAll('.modal[open], .vocab-panel.open, .toc-panel.open, .text-sheet.open, #upload-area:not(.hidden)')].filter(visible);
  const frame = open.at(-1) ?? document.body;
  const dialogs = open.filter((e) => e.matches('.modal[open]'));
  const root = popup && visible(popup) ? popup : dialogs.at(-1) ?? open.find((e) => !e.matches('#upload-area')) ?? frame;
  const base = root.getBoundingClientRect();
  const rtl = getComputedStyle(root).direction === 'rtl';
  const from = (r) => Math.round(rtl ? base.right - r.right : r.left - base.left);
  const isControl = (e) => e.closest('button, .btn, [role=tab], .joined-row, .level-band-row, input, select');
  const rows = [];
  const add = (rect, kind, text, size) => {
    if (rect.width < 2 || rect.height < 2 || rect.bottom < base.top || rect.top > base.bottom - 4) return;
    const x = rect.left + 3, y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(Math.max(1, x), y);
    if (!hit || (!root.contains(hit) && hit !== root && !popup)) return;
    rows.push({ x: from(rect), end: from(rect) + rect.width, top: rect.top, bottom: rect.bottom, mid: y, kind, text, size });
  };
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  const cards = new Map();
  for (let n = walk.currentNode; n; n = walk.nextNode()) {
    if (n.nodeType === 3) {
      if (!n.textContent.trim() || !visible(n.parentElement)) continue;
      const button = isControl(n.parentElement);
      const pill = button && getComputedStyle(button).backgroundColor !== 'rgba(0, 0, 0, 0)' && button.getBoundingClientRect().height < 64 && !button.matches('[class*=row]:not(.joined-row)');
      const range = document.createRange(); range.selectNodeContents(n);
      const r = range.getClientRects()[0];
      if (r) pill ? add(button.getBoundingClientRect(), 'button', button.textContent.trim().slice(0, 24)) : add(r, 'text', n.textContent.trim().slice(0, 24), parseFloat(getComputedStyle(n.parentElement).fontSize));
    } else if (visible(n)) {
      const r = n.getBoundingClientRect();
      if (n.matches('svg, img, canvas')) { if (!n.closest('.btn')) add(r, 'icon', n.getAttribute('class') ?? n.localName); continue; }
      const s = getComputedStyle(n);
      if (r.width > base.width * 0.6 && r.width < base.width - 4 && r.height > 56 && parseFloat(s.borderStartStartRadius) >= 8 && s.backgroundColor !== 'rgba(0, 0, 0, 0)' && r.top < base.bottom) {
        const k = from(r); cards.set(k, [...(cards.get(k) ?? []), String(n.className).split(' ')[0]]);
      }
    }
  }
  const first = [], afterIcon = [];
  for (const row of rows) {
    const before = rows.filter((o) => o !== row && o.top < row.mid && o.bottom > row.mid && o.end <= row.x + 1);
    if (!before.length) first.push(row);
    else if (row.kind === 'text' && before.every((o) => o.kind === 'icon')) afterIcon.push(row);
  }
  const tally = (list) => { const t = {}; for (const i of list) (t[i.x] ??= []).push(i.text); return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, [v.length, v[0]]])); };
  const title = root.querySelector('.frame-title, .vt-word-top h2, h2, h1');
  const range = title && document.createRange(); if (range) range.selectNodeContents(title);
  const tr = range?.getBoundingClientRect();
  return { width: Math.round(base.width), title: title && { text: title.textContent.trim().slice(0, 24), x: from(tr), middle: Math.round((tr.top + tr.height / 2 - base.top) * 10) / 10, size: parseFloat(getComputedStyle(title).fontSize) },
    cards: Object.fromEntries(cards), text: tally(first.filter((r) => r.kind === 'text')), icons: tally(first.filter((r) => r.kind === 'icon')), buttons: tally(first.filter((r) => r.kind === 'button')), afterIcon: tally(afterIcon) };
}
export const edgesOnPage = (page) => page.evaluate(edgesInPage);
