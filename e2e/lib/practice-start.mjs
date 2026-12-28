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
