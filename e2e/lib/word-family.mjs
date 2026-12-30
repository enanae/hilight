/** The Family page of a word (src/app/components/vocab/FamilyTree.tsx): its circles, its three buttons and its card. */

/** Shows one group of the family's words in the circles, by the name on its button ("Not in this book"). */
export async function showFamilyGroup(page, name) {
  await page.waitFor((wanted) => [...document.querySelectorAll('.vb-family-groups button:not(:disabled)')].some((b) => b.textContent === wanted), { message: `the button ${name}` }, name);
  await page.clickButton(name, { within: '.vb-family-groups' });
  await page.waitFor((wanted) => document.querySelector('.vb-family-groups [aria-pressed="true"]')?.textContent === wanted, { message: `the words of ${name}` }, name);
}

/** The words in the circles now, without "N more". */
export const wordsInCircles = (page) =>
  page.evaluate(() => [...document.querySelectorAll('.vb-tree-relatives .vb-node:not(.vb-node-more) .vb-node-word')].map((node) => node.textContent));

/** Every word of the family in a circle, over its groups. */
export async function wordsOfFamily(page) {
  const groups = await page.evaluate(() => [...document.querySelectorAll('.vb-family-groups button:not(:disabled)')].map((b) => b.textContent));
  const words = [];
  for (const group of groups) {
    await showFamilyGroup(page, group);
    words.push(...(await wordsInCircles(page)));
  }
  return words;
}

/** Presses the circle of a word, in the group that has it, and waits for its card. False when no circle shows it. */
export async function pressWordOfFamily(page, word) {
  const groups = await page.evaluate(() => [...document.querySelectorAll('.vb-family-groups button:not(:disabled)')].map((b) => b.textContent));
  for (const group of groups) {
    await showFamilyGroup(page, group);
    const pressed = await page.evaluate((wanted) => {
      const node = [...document.querySelectorAll('.vb-tree-relatives .vb-node')].find((n) => n.querySelector('.vb-node-word')?.textContent === wanted);
      node?.click();
      return Boolean(node);
    }, word);
    if (!pressed) continue;
    await page.waitFor(() => document.querySelector('.vb-family-card') !== null, { message: `the card of ${word}` });
    return true;
  }
  return false;
}
