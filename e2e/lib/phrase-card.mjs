/**
 * Presses the card of the expression or grammar pattern a word's panel shows (word panel family round, 17 Dec 2026:
 * a fixed expression has the pattern's card too, in place of a "Show the whole phrase" button), once it stays put:
 * the panel's top edge follows what the line holds as lookups arrive.
 */
export async function pressPhraseCard(page) {
  const where = () => page.evaluate(() => {
    const card = window.__e2e.popup()?.querySelector('button.pattern-card');
    return card ? window.__e2e.rect(card) : null;
  });
  let last = null;
  for (let i = 0; i < 60; i++) {
    const now = await where();
    if (now && last && now.x === last.x && now.y === last.y) break;
    last = now ?? last;
    await new Promise((done) => setTimeout(done, 100));
  }
  if (!last) throw new Error("no expression or pattern card in the word's panel");
  await page.click(last.x, last.y);
}
