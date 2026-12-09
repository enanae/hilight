/** Motion probe: the Text sheet on a phone, its box while it rises and after it closes. */
export const onlyWhenNamed = true;
import { setMotion, log, wait } from './probe-motion-lib.mjs';

export async function phoneTextSheet(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812 });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 600 });
  await setMotion(page, false);
  await page.openDesk();
  await page.settled({ atLeast: 400 });
  await page.clickButton('Text', { within: '#desk' });
  const seen = [];
  for (let i = 0; i < 8; i++) {
    seen.push(await page.evaluate(() => {
      const s = document.querySelector('#text-sheet');
      const r = s.getBoundingClientRect();
      return `${Math.round(performance.now())}: top${Math.round(r.top)} h${Math.round(r.height)} ${s.className} disp=${getComputedStyle(s).display} tr=${getComputedStyle(s).translate}`;
    }));
    await wait(40);
  }
  await page.screenshot('/tmp/textsheet.png');
  log('vars', await page.evaluate(() => { const s=document.querySelector('#text-sheet'); const cs=getComputedStyle(s); const ra=s.parentElement.getBoundingClientRect(); return `foot=${cs.getPropertyValue('--hl-foot-h')} head=${cs.getPropertyValue('--hl-head-h')} maxh=${cs.maxHeight} parent=${s.parentElement.className} ph=${Math.round(ra.height)} children=${s.children.length} scrollH=${s.scrollHeight}`; }));
  log('text sheet open', '\n  ' + seen.join('\n  '));
  await page.clickButton('Close', { within: '#footline' });
  const after = [];
  for (let i = 0; i < 5; i++) {
    after.push(await page.evaluate(() => {
      const s = document.querySelector('#text-sheet');
      const r = s.getBoundingClientRect();
      return `top${Math.round(r.top)} h${Math.round(r.height)} ${s.className} disp=${getComputedStyle(s).display} vis=${getComputedStyle(s).visibility}`;
    }));
    await wait(40);
  }
  log('text sheet close', '\n  ' + after.join('\n  '));
}
