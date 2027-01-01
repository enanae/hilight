// Opens sentences of a word in Vocabulary with Open in book, with a real finger, and looks whether the book is at them
// (Ane, 30 Dec 2026: for Hagrid the book stayed where she was reading). `faults` must be empty. Run with the
// iphone-probe workflow, pack es.
(() => {
  const STEP_KEY = 'hilight-probe-open-in-book';
  const { sleep, post, until, report, openTheBook, emptyTheDevice, answerForWiktionary } = window.walk;

  answerForWiktionary();

  const tapped = async (find, what) => window.hand.tap(await until(find, what));
  const inPanel = (selector, text) => () => [...document.querySelectorAll(`#vocab-panel ${selector}`)].find((el) => el.checkVisibility() && (!text || el.textContent.trim().startsWith(text)));
  const scroller = () => document.querySelector('.epub-scroller');

  /** Where the book is, and the word it was opened at. */
  function place() {
    const found = document.querySelector('.book-host').shadowRoot.querySelector('.hl-found');
    const box = found?.getBoundingClientRect();
    return { top: Math.round(scroller().scrollTop), found: found?.textContent ?? null, at: box ? Math.round(box.top) : null, inView: box ? box.top > 0 && box.bottom < innerHeight : false };
  }

  async function openASentence(row) {
    const before = place();
    await tapped(() => document.getElementById('btn-desk'), 'the menu');
    await tapped(() => [...document.querySelectorAll('#desk button')].find((el) => el.textContent.trim().startsWith('Vocabulary')), 'Vocabulary');
    await tapped(inPanel('button', 'Most frequent'), 'Most frequent');
    await sleep(1500);
    await tapped(() => document.querySelectorAll('#vocab-panel .vb-row .vb-row-btn')[row], `row ${row}`);
    await tapped(inPanel('.vt-tabs button', 'Context'), 'Context');
    await until(inPanel('.vt-sentence-toggle'), 'the sentences');
    await sleep(1000);
    const last = [...document.querySelectorAll('#vocab-panel .vt-sentence-row')].at(-1);
    last.scrollIntoView({ block: 'center' });
    await sleep(500);
    if (!last.classList.contains('open')) await window.hand.tap(last.querySelector('.vt-sentence-toggle'));
    const open = await until(() => last.querySelector('.vt-read-there'), 'Open in book');
    open.scrollIntoView({ block: 'center' });
    await sleep(500);
    await window.hand.tap(open);
    const seen = [];
    for (let i = 0; i < 8; i++) {
      await sleep(400);
      seen.push(place());
    }
    await report(`sentence ${row}`, { sentence: last.textContent.slice(0, 80), before, seen, faults: seen.at(-1).inView ? [] : ['the sentence is not on the screen'] });
    await sleep(3000);
    await post(`/probe/shot?name=sentence-${row}`);
  }

  async function walk() {
    await window.hand.closeTips();
    await openTheBook('spanish');
    await window.hand.findThePage();
    for (const row of [0, 1, 4]) await openASentence(row);
  }

  async function run() {
    const stage = localStorage.getItem(STEP_KEY) ?? 'empty';
    if (stage === 'done') return;
    if (stage === 'empty') {
      await emptyTheDevice();
      localStorage.setItem(STEP_KEY, 'walk');
      localStorage.setItem('hilight-first-hint', 'seen');
      return location.reload();
    }
    localStorage.setItem(STEP_KEY, 'done');
    try {
      await walk();
      await post('/probe/report', { step: 'done', faults: [] });
    } catch (error) {
      await post('/probe/shot?name=stopped');
      await post('/probe/report', { step: 'error', faults: [`not reached: ${error.message}`] });
    }
    await window.hand.end();
  }
  addEventListener('load', () => void run());
})();
