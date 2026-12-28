/** What the tool reads in the page for its record. None of it is told to the reader. */

/**
 * Before a press: where the words on screen are, and what is under the finger or the pointer.
 * @param {{ x: number, y: number } | null} point where the press lands; null for keys and typing
 */
export function beforePress(page, point) {
  return page.evaluate((p) => {
    const placed = [];
    for (const [i, word] of window.__e2e.words().entries()) {
      const r = word.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight && r.width > 0) placed.push([i, r.left, r.top]);
    }
    const nameOf = (el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
    let under = null;
    if (p) {
      let el = document.elementFromPoint(p.x, p.y);
      if (el?.shadowRoot) el = el.shadowRoot.elementFromPoint(p.x, p.y) ?? el;
      const control = el?.closest('button, [role="button"], [role="tab"], [role^="menuitem"], a, input, label, summary');
      const word = el?.closest('.hl-word');
      const target = control ?? word ?? el;
      if (target) {
        const r = target.getBoundingClientRect();
        under = { kind: control ? 'control' : word ? 'word of the text' : 'nothing to press', name: nameOf(target), x: r.left, y: r.top, w: r.width, h: r.height };
      }
    }
    return { placed, under };
  }, point);
}

/**
 * After a press: how the text moved (by the same amount for all words, or a reflow when they moved against each other),
 * how far the word in focus is from what covers the page, and how far the pressed control moved when it is still there.
 */
export function afterPress(page, before) {
  return page.evaluate((b) => {
    const words = window.__e2e.words();
    const shifts = b.placed.filter(([i]) => words[i]).map(([i, x, y]) => {
      const r = words[i].getBoundingClientRect();
      return [r.left - x, r.top - y];
    });
    const median = (values) => (values.length ? values.map(Math.round).sort((a, c) => a - c)[Math.floor(values.length / 2)] : 0);
    const scrollX = median(shifts.map(([dx]) => dx));
    const scroll = median(shifts.map(([, dy]) => dy));
    const reflowed = shifts.filter(([dx, dy]) => Math.abs(dy - scroll) > 1 || Math.abs(dx - scrollX) > 1).length;

    // The word whose panel is open, else the outline around an open phrase; below zero, the cover hides it.
    const focus = window.__e2e.root()?.querySelector('.hl-word.hl-pressed, .hl-phrase-outline') ?? null;
    const cover = document.querySelector('.hl-popup[role="dialog"], #desk, .text-sheet.open');
    let focusGap = null;
    if (focus && cover) {
      const f = focus.getBoundingClientRect();
      const c = cover.getBoundingClientRect();
      const beside = c.bottom > f.top && c.top < f.bottom && (c.left >= f.right || c.right <= f.left);
      if (beside) focusGap = Math.round(c.left >= f.right ? c.left - f.right : f.left - c.right);
      else focusGap = Math.round(c.top >= f.top ? c.top - f.bottom : f.top - c.bottom);
    }

    let pressedMoved = null;
    if (b.under?.kind === 'control') {
      const nameOf = (el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
      const controls = [...document.querySelectorAll('button, [role="button"], [role="tab"], [role^="menuitem"], a, input, label, summary')];
      const same = controls.find((el) => nameOf(el) === b.under.name && el.getBoundingClientRect().width > 0);
      const r = same?.getBoundingClientRect();
      if (r) pressedMoved = Math.round(Math.hypot(r.left - b.under.x, r.top - b.under.y));
    }
    return { text: { scroll, scrollX, reflowed, words: shifts.length, focusGap }, pressedMoved };
  }, before);
}

/** Whether the screen says that something is on its way ("Looking up…", a book that opens): a person would wait for it. */
export function saysWait(page) {
  return page.evaluate(() => {
    const signs = [...document.querySelectorAll('.hl-wait-words')];
    return window.__e2e.busy() || signs.some(window.__e2e.visible);
  });
}

/** The reader's saved words and phrases, from the app's databases. */
export function savedWords(page) {
  return page.evaluate(async () => {
    // Only databases the app has made: opening one by name would create it empty, and the app would take it as made.
    const made = new Set((await indexedDB.databases()).map((db) => db.name));
    const rowsOf = (name) =>
      new Promise((resolve) => {
        if (!made.has(name)) return resolve([]);
        const request = indexedDB.open(name);
        request.onerror = () => resolve([]);
        request.onsuccess = async () => {
          const db = request.result;
          const stores = [...db.objectStoreNames].map(
            (store) =>
              new Promise((done) => {
                const all = db.transaction(store).objectStore(store).getAll();
                all.onsuccess = () => done(all.result);
                all.onerror = () => done([]);
              }),
          );
          const rows = (await Promise.all(stores)).flat();
          db.close();
          resolve(rows.filter((row) => row && typeof row === 'object'));
        };
      });
    const words = (await rowsOf('hilight-vocab')).filter((row) => 'word' in row && 'level' in row).map(({ word, level }) => ({ word, level }));
    const phrases = (await rowsOf('hilight-phrases')).filter((row) => 'text' in row).map(({ text, level }) => ({ text, level }));
    return { words, phrases };
  });
}
