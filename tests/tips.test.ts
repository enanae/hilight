import { afterEach, describe, expect, it, vi } from 'vitest';

/** The tips module as a fresh load of the app sees it, with these values stored. */
async function loaded(stored: Record<string, string> = {}) {
  localStorage.clear();
  for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value);
  vi.resetModules();
  return import('../src/app/tips');
}

/** A finger on the page, so the touch tips apply. */
function touchThePage(): void {
  window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch' }));
}

describe('first-time tips', () => {
  afterEach(() => localStorage.clear());

  it('teach a new reader on a phone one gesture at a time, in order', async () => {
    const tips = await loaded();
    touchThePage();
    expect(tips.currentTip.value?.text).toBe('Tap a word to see its definition.');
    tips.tipDone('meaning');
    expect(tips.currentTip.value).toMatchObject({ event: 'word-by-word', demo: 'arrows' });
    tips.tipDone('word-by-word');
    expect(tips.currentTip.value?.event).toBe('phrase');
    tips.tipDone('phrase');
    expect(tips.currentTip.value).toMatchObject({ event: 'ends', place: 'phrase' });
    tips.tipDone('ends');
    expect(tips.currentTip.value).toBeNull();
  });

  it("name the reader's own levels when a tap marks (QM3)", async () => {
    const levels = [
      { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
      { id: 1, name: 'New', color: 'amber', style: 'highlight' },
      { id: 3, name: 'Seen', color: 'teal', style: 'highlight' },
      { id: 2, name: 'Got it', color: 'green', style: 'none' },
    ];
    const tips = await loaded({ 'hilight-touch-gestures': 'ring', 'hilight-levels': JSON.stringify(levels) });
    touchThePage();
    expect(tips.currentTip.value?.text).toBe('Tap a word to mark it New. Tap again for Got it.');
  });

  it('skip a gesture the reader found before its tip came', async () => {
    const tips = await loaded();
    touchThePage();
    tips.tipDone('phrase');
    tips.tipDone('meaning');
    expect(tips.currentTip.value?.event).toBe('word-by-word');
    tips.tipDone('word-by-word');
    expect(tips.currentTip.value?.event).toBe('ends');
  });

  it('teach a mouse its own gestures, ending with the keyboard way in', async () => {
    const tips = await loaded();
    window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'mouse' }));
    expect(tips.currentTip.value?.text).toBe('Click a word to mark it Learning. Click again for Known.');
    tips.tipDone('level-tap');
    // RT9: after the first click, what a click does, with a card open too, and how to get a definition.
    expect(tips.currentTip.value?.text).toBe("A click changes a word's level, also while a word is open. Right-click a word for its definition.");
    for (const event of ['meaning', 'phrase'] as const) tips.tipDone(event);
    expect(tips.currentTip.value?.text).toBe('Press → or Tab to open the first new word on screen.');
  });

  it("follow the gesture map's mouse row once it is swapped, at once", async () => {
    const tips = await loaded();
    const { clickChangesLevel } = await import('../src/app/level-ring');
    window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'mouse' }));
    clickChangesLevel.value = false;
    expect(tips.currentTip.value?.text).toBe('Click a word to see its definition.');
    tips.tipDone('meaning');
    expect(tips.currentTip.value?.text).toBe('Right-click a word to mark it Learning. Right-click again for Known.');
    clickChangesLevel.value = true;
  });

  it('follow the gestures chosen in Settings', async () => {
    const tips = await loaded({ 'hilight-touch-gestures': 'ring' });
    touchThePage();
    expect(tips.currentTip.value?.text).toBe('Tap a word to mark it Learning. Tap again for Known.');
  });

  it('are not shown to a reader who saw the first-visit hint they replace', async () => {
    const tips = await loaded({ 'hilight-first-hint': 'seen' });
    expect(tips.currentTip.value).toBeNull();
  });

  it('stop for good at the ×, and Help starts them over', async () => {
    const tips = await loaded();
    touchThePage();
    tips.tipDone('meaning');
    tips.turnTipsOff();
    expect(tips.currentTip.value).toBeNull();
    expect((await loaded({ 'hilight-tips': localStorage.getItem('hilight-tips')! })).currentTip.value).toBeNull();
    const again = await loaded({ 'hilight-tips': localStorage.getItem('hilight-tips')! });
    touchThePage();
    again.startTipsAgain();
    expect(again.currentTip.value?.event).toBe('meaning');
  });

  it('let the ends tip go after two phrases, dragged or not', async () => {
    const tips = await loaded();
    touchThePage();
    for (const event of ['meaning', 'word-by-word', 'phrase'] as const) tips.tipDone(event);
    tips.endsTipShown();
    expect(tips.currentTip.value?.event).toBe('ends');
    tips.endsTipShown();
    expect(tips.currentTip.value).toBeNull();
  });

  it('remember what was done across loads', async () => {
    const first = await loaded();
    touchThePage();
    first.tipDone('meaning');
    const second = await loaded({ 'hilight-tips': localStorage.getItem('hilight-tips')! });
    touchThePage();
    expect(second.currentTip.value?.event).toBe('word-by-word');
  });
});
