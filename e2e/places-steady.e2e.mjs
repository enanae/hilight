/**
 * Nothing jumps while a place opens (launch checklist F5): for the well-used reader, each place of the menu is opened
 * on a phone four times slower and on a laptop, and the browser's own layout-shift record is read. A shift that comes
 * more than half a second after the reader's press (the browser marks those as without recent input) is something
 * arriving late and pushing what is already shown, which the reader sees as a jump. The opening slide itself comes
 * with the press and is not counted.
 */
import assert from 'node:assert/strict';
import { LAPTOP, PHONE, PLACES, closeAll, openFullReader, openPlace, settle } from './lib/full-reader.mjs';

export const knownDefects = {};
export const timeouts = { phonePlacesOpenWithoutJumps: 300_000, laptopPlacesOpenWithoutJumps: 300_000 };

const WATCH = `window.__shifts = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue;
      for (const s of entry.sources ?? []) {
        const node = s.node;
        const name = node ? String(node.id || (typeof node.className === 'string' ? node.className : '') || node.nodeName).slice(0, 60) : '?';
        window.__shifts.push({ name, moved: Math.round(s.currentRect.y - s.previousRect.y), across: Math.round(s.currentRect.x - s.previousRect.x), grew: Math.round(s.currentRect.height - s.previousRect.height) });
      }
    }
  }).observe({ type: 'layout-shift' });`;

async function placesOpenWithoutJumps(ctx, size, slowdown) {
  const page = await openFullReader(ctx, { ...size, before: (p) => p.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH }) });
  await settle(page, 1500);
  const jumps = {};
  for (const [name, selector] of PLACES) {
    await page.evaluate(() => (window.__shifts = []));
    if (slowdown > 1) await page.session.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
    await openPlace(page, name, selector);
    await settle(page, 1500);
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const found = (await page.evaluate(() => window.__shifts)).filter((s) => Math.abs(s.moved) > 2 || Math.abs(s.across) > 2 || Math.abs(s.grew) > 2);
    if (found.length > 0) jumps[name] = found;
    await closeAll(page);
  }
  assert.deepEqual(jumps, {}, 'nothing already shown moved after the place opened');
}

export async function phonePlacesOpenWithoutJumps(ctx) {
  await placesOpenWithoutJumps(ctx, PHONE, 4);
}

export async function laptopPlacesOpenWithoutJumps(ctx) {
  await placesOpenWithoutJumps(ctx, LAPTOP, 1);
}
