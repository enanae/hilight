/**
 * Opening a book (the stories O1 to O6 of "Seam fixes: stories"). O1: while a book opens with none on screen, the
 * page shows its title (the file's name until the title is read), where it came from and its size, a bar, and the
 * three steps, the current one in bold.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

export async function phoneOpeningShowsTheBookAndTheSteps(ctx) {
  const page = await ctx.newPage({});
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  // Slowed, so that the steps can be seen between frames.
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 20 });
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [`${process.cwd()}/public/starters/es.epub`]);
  const seen = new Map();
  for (let i = 0; i < 1000 && seen.size < 3; i++) {
    const shown = await page.evaluate(() => {
      const overlay = document.querySelector('.hl-loading-overlay.visible.first');
      if (!overlay) return null;
      return {
        title: overlay.querySelector('.hl-opening-title')?.textContent ?? null,
        from: overlay.querySelector('.hl-opening-from')?.textContent ?? null,
        steps: [...overlay.querySelectorAll('.hl-opening-steps li')].map((li) => `${li.className || 'todo'}:${li.textContent}`),
      };
    });
    if (shown) seen.set(shown.steps.join('|'), shown);
    if (!shown && seen.size > 0 && (await page.evaluate(() => window.__e2e.words().length > 0))) break;
    await sleep(5);
  }
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const finding = [...seen.values()].find((s) => s.steps[1].startsWith('now:'));
  assert.ok(finding, `the step that finds the story's start was shown: ${JSON.stringify([...seen.keys()])}`);
  assert.deepEqual(finding, {
    title: 'Ratón Pérez: cuento infantil',
    from: 'from Files · 477 KB',
    steps: ['done:Unpacked', 'now:Finding where the story starts', 'todo:Marking the words you know'],
  });
  await page.waitForBook();
}
