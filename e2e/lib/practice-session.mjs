/** Going through a session of Practice. */
/** Answer every card of the session as known, until its end. */
export async function answerToTheEnd(page) {
  for (let i = 0; i < 40; i++) {
    const kind = await page.waitFor(
      () => {
        if (document.querySelector('.practice-end')) return 'end';
        if (document.querySelector('.practice-card .hl-placeholder')) return null;
        if (document.querySelector('.practice-choice')) return 'choice';
        return document.querySelector('.practice-show, .practice-knew') ? 'recall' : null;
      },
      { timeout: 30_000, message: 'a card or the end' },
    );
    if (kind === 'end') return;
    if (kind === 'choice') {
      await page.key('1');
      await page.waitFor(() => document.querySelector('.practice-choice.right, .practice-choice.wrong'), { message: 'the pick shown' });
      await page.key('Enter');
    } else {
      await page.key(' ');
      await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
      await page.key('2');
    }
    await page.settled({ atLeast: 150 });
  }
}
