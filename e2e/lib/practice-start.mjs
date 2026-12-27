/**
 * Practice's start screen: its first row holds the words due today, or, when none are due, the words never practised,
 * and is named for what it holds (StartChoice.tsx anyName).
 */
export const DUE_OR_NEW = /Words due today|Words (and phrases )?not practised yet/;

/** Choose the first row, whichever of the two it holds. */
export async function chooseDueOrNew(page, { within = '.practice', timeout = 5000 } = {}) {
  const name = await page.waitFor(
    (inside) => {
      for (const start of ['Words due today', 'Words not practised yet', 'Words and phrases not practised yet']) if (window.__e2e.button(start, inside, true)) return start;
      return null;
    },
    { timeout, message: 'the words due today or the new words on the Practice start screen' },
    within,
  );
  await page.clickButton(name, { within, partial: true, timeout });
}
