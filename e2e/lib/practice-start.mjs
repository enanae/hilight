/**
 * Practice's start screen: its first row holds the words to practise today, or, when none are due, the words never
 * practised, and is named for what it holds (StartChoice.tsx).
 */
export const DUE_OR_NEW = /Words (and phrases )?(to practise today|not practised yet)/;

/** Choose the first row, whichever of the two it holds. */
export async function chooseDueOrNew(page, { within = '.practice', timeout = 5000 } = {}) {
  const name = await page.waitFor(
    (inside) => {
      for (const which of ['to practise today', 'not practised yet'])
        for (const what of ['Words', 'Words and phrases']) if (window.__e2e.button(`${what} ${which}`, inside, true)) return `${what} ${which}`;
      return null;
    },
    { timeout, message: 'the words due today or the new words on the Practice start screen' },
    within,
  );
  await page.clickButton(name, { within, partial: true, timeout });
}

/** Practice just opened: go to its rows, which are behind "Choose words to practise" once the reader is done for today. */
export async function showRows(page) {
  const START = '.practice-content:is([open], .practice-column)';
  await page.waitFor((start) => document.querySelector(`${start} .practice-make`), { message: 'the practice start' }, START);
  if (await page.evaluate((start) => document.querySelector(`${start} .practice-sources`) === null, START)) await page.clickButton('Choose words to practise', { within: START });
  await page.waitFor((start) => document.querySelector(`${start} .practice-sources`), { message: 'the rows to choose from' }, START);
}
