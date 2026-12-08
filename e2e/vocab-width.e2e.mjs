/**
 * The vocabulary panel's left edge (PanelResizer.tsx; Ane, 2026-12-02: "drag
 * out the panel to expand it"): wider than a phone a drag of the edge makes
 * the panel wider or narrower, between its own width and a limit that leaves
 * the book room; the width is kept across a reload; a double click or Home
 * goes back to the panel's own width; the arrow keys move the edge from the
 * keyboard. Beside the text (from 1100 px) the book makes room for it. The
 * footline's Close stays uncovered and in place however wide the panel is (Ane's rule).
 * A phone has no edge to drag.
 */
import assert from 'node:assert/strict';

const DESKTOP = { width: 1280, height: 800, mobile: false };
/** The panel's own width: its card's 21.25rem at 16 px, and the desk's 12 px gap on each side (laptop-layers.css). */
const OWN_WIDTH = 364;
/** At 1280 px the widest is 48rem (768 px): the book keeps more than its 22.5rem. */
const WIDEST = 768;

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

/** After a step: at least `ms` (the old fixed sleep), and on until nothing moves (Page.settled). */
const settle = (page, ms = 300) => page.settled({ atLeast: ms });

async function openPanel(ctx, size = DESKTOP) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await settle(page, 500);
  return page;
}

const panelWidth = (page) => page.evaluate(() => Math.round(document.querySelector('#vocab-panel').getBoundingClientRect().width));
const edge = (page) => page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .panel-resizer')));

/** Press the mouse on the panel's edge, move it by dx in steps, and let go. */
async function dragEdge(page, dx) {
  const { x, y } = await edge(page);
  await page.mouse('mouseMoved', x, y);
  await page.mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
  const steps = 8;
  for (let i = 1; i <= steps; i++) await page.mouse('mouseMoved', x + (dx * i) / steps, y, { button: 'left', buttons: 1 });
  await page.mouse('mouseReleased', x + dx, y, { button: 'left', buttons: 0, clickCount: 1 });
  await settle(page);
}

export async function desktopDraggingTheEdgeWidensThePanelOverTheBook(ctx) {
  const page = await openPanel(ctx);
  assert.equal(await panelWidth(page), OWN_WIDTH, 'the panel opens at its own width');
  const start = await edge(page);
  await dragEdge(page, -200);
  assert.equal(await panelWidth(page), OWN_WIDTH + 200, 'the panel follows the edge');
  const margin = await page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.querySelector('.reader-content-area')).marginRight)));
  // Story R1: the panel lies over the page, which keeps its place (the text never jumps).
  assert.equal(margin, 0, 'the book stays where it was under the wider panel');
  // The edge moved with the pointer: it is under the pointer where the drag let go.
  const after = await edge(page);
  assert.ok(Math.abs(after.x - (start.x - 200)) <= 1, `the edge is where the pointer let go: ${after.x} for ${start.x - 200}`);
}

export async function desktopTheWidthIsKeptAcrossAReload(ctx) {
  const page = await openPanel(ctx);
  await dragEdge(page, -160);
  assert.equal(await panelWidth(page), OWN_WIDTH + 160);
  await page.reload();
  await page.waitForBook();
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the panel again' });
  await settle(page, 500);
  assert.equal(await panelWidth(page), OWN_WIDTH + 160, 'the panel opens at the width it was given');
  // A double click goes back to the panel's own width, and that is kept too.
  const { x, y } = await edge(page);
  await page.mouse('mousePressed', x, y, { button: 'left', clickCount: 1 });
  await page.mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 });
  await page.mouse('mousePressed', x, y, { button: 'left', clickCount: 2 });
  await page.mouse('mouseReleased', x, y, { button: 'left', clickCount: 2 });
  await settle(page);
  assert.equal(await panelWidth(page), OWN_WIDTH, 'a double click: its own width');
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-vocab-width')), '', 'nothing kept');
}

export async function desktopTheEdgeStopsAtTheLimits(ctx) {
  const page = await openPanel(ctx);
  await dragEdge(page, -1000);
  assert.equal(await panelWidth(page), WIDEST, 'no wider than 48rem');
  await dragEdge(page, 1000);
  assert.equal(await panelWidth(page), OWN_WIDTH, 'no narrower than its own width');
}

export async function desktopTheArrowKeysMoveTheEdge(ctx) {
  const page = await openPanel(ctx);
  await page.evaluate(() => document.querySelector('#vocab-panel .panel-resizer').focus());
  await page.key('ArrowLeft');
  await page.key('ArrowLeft');
  await settle(page);
  assert.equal(await panelWidth(page), OWN_WIDTH + 32, 'Left widens by 16 px a press');
  await page.key('ArrowRight');
  await settle(page);
  assert.equal(await panelWidth(page), OWN_WIDTH + 16, 'Right narrows');
  await page.key('Home');
  await settle(page);
  assert.equal(await panelWidth(page), OWN_WIDTH, 'Home: its own width');
}

export async function desktopCloseStaysUnderThePointerWithAWidePanel(ctx) {
  const page = await openPanel(ctx);
  await dragEdge(page, -1000);
  const before = await page.buttonCenter('Close', { within: '#footline' });
  const hit = await page.evaluate((x, y) => document.elementFromPoint(x, y)?.closest('button')?.id, before.x, before.y);
  assert.equal(hit, 'btn-desk', 'the wide panel leaves the footline uncovered');
  await page.click(before.x, before.y);
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Close closes the panel' });
  await settle(page, 500);
  const after = await page.buttonCenter('Menu', { within: '#footline' });
  assert.ok(Math.abs(after.y - before.y) < 1, `⋯ is on the line where Close was (${after.y} and ${before.y})`);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'and the desk opens it again' });
}

export async function phoneHasNoEdgeToDrag(ctx) {
  const page = await openPanel(ctx, {});
  const shown = await page.evaluate(() => getComputedStyle(document.querySelector('#vocab-panel .panel-resizer')).display);
  assert.equal(shown, 'none', 'no edge on a phone');
  assert.equal(await panelWidth(page), 375, 'the panel fills the phone');
}
