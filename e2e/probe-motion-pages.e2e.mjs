/**
 * Motion probe: page and chapter turns. A chapter turned with the button above the text (left-to-right and
 * right-to-left books), vertical pages turned with a swipe or the wheel, and Settings' pages. Prints the turn's
 * keyframes (which side it comes from), the pressed button's place every frame, and what heading shows every frame.
 */
export const onlyWhenNamed = true;

import { setMotion, startSampling, stopSampling, animLines, log, wait } from './probe-motion-lib.mjs';

async function open(ctx, book, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  // The language pack's question (Chinese, Japanese, Korean books) answered beforehand: without the pack, as other tests.
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ zh: 'no', ja: 'no', ko: 'no' })));
  await page.openBook(book);
  await page.settled({ atLeast: 600 });
  await setMotion(page, false);
  return page;
}

/** Sample the button and the heading in the shadow root every frame while `action` runs. */
async function turnSample(page, label, selector, action) {
  await page.evaluate((sel) => {
    const out = [];
    window.__turn = out;
    const t0 = performance.now();
    const tick = () => {
      if (window.__turn !== out) return;
      const root = window.__e2e.root();
      const b = root?.querySelector(`${sel}:not([hidden])`);
      const r = b?.getBoundingClientRect();
      const s = window.__e2e.scroller();
      const st = getComputedStyle(s);
      const h = root?.querySelector('h1, h2')?.textContent.trim().slice(0, 20);
      out.push({ t: Math.round(performance.now() - t0), b: r ? `${Math.round(r.left)},${Math.round(r.top)}` : '-', tr: st.transform === 'none' ? '' : st.transform.replace('matrix(1, 0, 0, 1, ', '(').replace(')', ''), op: st.opacity, h, top: Math.round(s.scrollTop), left: Math.round(s.scrollLeft) });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, selector);
  await startSampling(page, {});
  await action();
  await wait(600);
  const s = await stopSampling(page);
  const frames = await page.evaluate(() => {
    const f = window.__turn;
    window.__turn = null;
    return f;
  });
  log(label, 'anims:\n   ' + animLines(s.anims.filter((a) => !/spin|tip-|background-color|color/.test(a.name))).join('\n   '));
  log(label, 'frames:', frames.slice(0, 30).map((f) => `${f.t}:${f.b}${f.tr ? ' tr' + f.tr : ''}${f.op !== '1' ? ' o' + f.op : ''} [${f.h}] st${f.top}/${f.left}`).join(' | '));
  if (s.gaps.length) log(label, 'gaps', JSON.stringify(s.gaps));
}

async function chapterTurns(ctx, book, size, label) {
  const page = await open(ctx, book, size);
  for (let i = 0; i < 2; i++) {
    const b = await page.evaluate(() => {
      const el = window.__e2e.root()?.querySelector('.hl-start-next:not([hidden])');
      return el ? window.__e2e.rect(el) : null;
    });
    if (!b) {
      log(label, 'no Next above the text');
      break;
    }
    await turnSample(page, `${label} next-chapter ${i + 1}`, '.hl-start-next', () => page.click(b.x, b.y));
    await page.settled({ atLeast: 300 });
  }
  const p = await page.evaluate(() => {
    const el = window.__e2e.root()?.querySelector('.hl-start-banner:not([hidden])');
    return el ? window.__e2e.rect(el) : null;
  });
  if (p) await turnSample(page, `${label} previous-chapter`, '.hl-start-banner', () => page.click(p.x, p.y));
  // The chapter's end: "Go on to" below the text.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.settled({ atLeast: 400 });
  const go = await page.evaluate(() => {
    const root = window.__e2e.root();
    const el = [...root.querySelectorAll('button')].find((x) => /Go on|Next|Siguiente/i.test(x.textContent) && window.__e2e.inView(x));
    return el ? { ...window.__e2e.rect(el), name: el.textContent.trim().slice(0, 30), cls: el.className } : null;
  });
  log(label, 'chapter end button', JSON.stringify(go));
  if (go) await turnSample(page, `${label} go-on-at-chapter-end`, '.' + go.cls.split(' ')[0], () => page.click(go.x, go.y));
}

export async function phoneChapterTurns(ctx) {
  await chapterTurns(ctx, ctx.books.chapters, { width: 375, height: 812 }, 'phone ltr');
}
export async function laptopChapterTurns(ctx) {
  await chapterTurns(ctx, ctx.books.chapters, { width: 1280, height: 800, mobile: false }, 'laptop ltr');
}
export async function phoneArabicChapterTurns(ctx) {
  await chapterTurns(ctx, ctx.books.arabic, { width: 375, height: 812 }, 'phone rtl');
}

async function verticalTurns(ctx, size, label) {
  const page = await open(ctx, ctx.books.chineseVertical, size);
  const vertical = await page.evaluate(() => window.__e2e.scroller().dataset.writing);
  log(label, 'writing', vertical);
  const turn = async (forward) => {
    if (page.mobile) {
      const x0 = forward ? 100 : 280;
      await page.touch('touchStart', [{ x: x0, y: 400 }]);
      for (let i = 1; i <= 6; i++) {
        await page.touch('touchMove', [{ x: x0 + (forward ? 1 : -1) * i * 25, y: 402 }]);
        await wait(16);
      }
      await page.touch('touchEnd', []);
    } else {
      await page.mouse('mouseMoved', 640, 400);
      await page.mouse('mouseWheel', 640, 400, { deltaX: 0, deltaY: forward ? 200 : -200 });
    }
  };
  await turnSample(page, `${label} vertical forward 1`, '.none', () => turn(true));
  await page.settled({ atLeast: 400 });
  await turnSample(page, `${label} vertical forward 2`, '.none', () => turn(true));
  await page.settled({ atLeast: 400 });
  await turnSample(page, `${label} vertical back`, '.none', () => turn(false));
}

export async function phoneVerticalTurns(ctx) {
  await verticalTurns(ctx, { width: 375, height: 812 }, 'phone');
}
export async function laptopVerticalTurns(ctx) {
  await verticalTurns(ctx, { width: 1280, height: 800, mobile: false }, 'laptop');
}
