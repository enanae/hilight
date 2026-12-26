/** Keep count of the page's language pack workers as they start and end; returns the count now. */
export async function watchPackWorkers(page) {
  const running = new Set();
  page.session.on('Target.attachedToTarget', ({ sessionId, targetInfo }) => {
    if (/(kiwi|sudachi)\.worker/.test(targetInfo.url)) running.add(sessionId);
  });
  page.session.on('Target.detachedFromTarget', ({ sessionId }) => running.delete(sessionId));
  await page.session.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  return () => running.size;
}
