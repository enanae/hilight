/**
 * Reads the places of a design's touches off a page in the browser (Playwright), so that nobody has to measure them.
 *
 *   const touches = await touchesOnPage(page, { level: '[data-level="learning"]', next: '.next-word' });
 */
export async function touchesOnPage(page, selectors) {
  const touches = [];
  for (const [move, selector] of Object.entries(selectors)) {
    const box = await page.locator(selector).first().boundingBox();
    if (!box) throw new Error(`"${move}" (${selector}) is not on the page`);
    touches.push({ move, x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width, h: box.height });
  }
  return touches;
}
