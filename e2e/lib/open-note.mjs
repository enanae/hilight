/**
 * Open the note of the word in the panel: on a phone's full panel, "Add a note" (or "Your note") beside Translate the
 * sentence (word panel tabs round, 9 Dec); on a laptop's card, its Note tab.
 */
export async function openNote(page) {
  const at = await page.waitFor(
    () => {
      const button = [...(window.__e2e.popup()?.querySelectorAll('button') ?? [])].find((b) => /^(Add a note|Your note|Note)$/.test(b.textContent.trim()));
      if (!button) return null;
      button.scrollIntoView({ block: 'nearest' });
      return window.__e2e.rect(button);
    },
    { message: 'the way to the note' },
  );
  await page.click(at.x, at.y);
}
