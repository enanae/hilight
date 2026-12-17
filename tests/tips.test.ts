/** Tips only when a longer way was used, once each (round A, story MA8). */
import { afterEach, describe, expect, it, vi } from 'vitest';

/** The tips module as a fresh load of the app sees it, with these values stored. */
async function loaded(stored: Record<string, string> = {}) {
  localStorage.clear();
  for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value);
  vi.resetModules();
  return { tips: await import('../src/app/tips'), events: await import('../src/app/tip-events') };
}

/** A finger on the page, so the touch tips apply. */
function touchThePage(): void {
  window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch' }));
}

/** A line of words on a page, each knowing the next and the one before; `known` are passed over as not new. */
function line(count: number, known: number[] = []) {
  const spans = Array.from({ length: count }, () => document.createElement('span'));
  const wordBeside = (from: HTMLElement, dir: 1 | -1, rule: 'every' | 'not-known' | 'highlighted') => {
    for (let i = spans.indexOf(from) + dir; i >= 0 && i < spans.length; i += dir) if (rule === 'every' || !known.includes(i)) return { span: spans[i]! };
    return null;
  };
  return { spans, wordBeside };
}

describe('tips (MA8)', () => {
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('show none as a book opens: no tip until a longer way is used', async () => {
    const { tips } = await loaded();
    touchThePage();
    expect(tips.shownTip.value).toBeNull();
  });

  it('show › after the next new word was opened by a tap three times in a row, once ever', async () => {
    vi.useFakeTimers();
    const { tips, events } = await loaded();
    touchThePage();
    // Words 1 and 3 are known: the next new word after 0 is 2, then 4, then 5.
    const { spans, wordBeside } = line(8, [1, 3]);
    for (const i of [0, 2, 4]) {
      events.wordOpenedByTap(spans[i]!, wordBeside);
      vi.advanceTimersByTime(10_000);
    }
    expect(tips.shownTip.value).toBeNull();
    events.wordOpenedByTap(spans[5]!, wordBeside);
    expect(tips.shownTip.value?.tip).toMatchObject({ event: 'word-by-word', text: 'When a word is open, the › arrow takes you to the next new word.' });
    tips.closeTip();
    for (const i of [0, 2, 4, 5]) {
      events.wordOpenedByTap(spans[i]!, wordBeside);
      vi.advanceTimersByTime(10_000);
    }
    expect(tips.shownTip.value).toBeNull();
  });

  it('show the keys instead, with a mouse', async () => {
    vi.useFakeTimers();
    const { tips, events } = await loaded();
    window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'mouse' }));
    const { spans, wordBeside } = line(6);
    for (const i of [0, 1, 2, 3]) {
      events.wordOpenedByTap(spans[i]!, wordBeside);
      vi.advanceTimersByTime(10_000);
    }
    expect(tips.shownTip.value?.tip.text).toBe('Press → or Tab to open the first new word on screen.');
  });

  it('show the phrase tip after two words side by side were opened within a few seconds', async () => {
    vi.useFakeTimers();
    const { tips, events } = await loaded();
    touchThePage();
    const { spans, wordBeside } = line(6);
    events.wordOpenedByTap(spans[0]!, wordBeside);
    vi.advanceTimersByTime(events.NEIGHBOURS_MS + 1);
    events.wordOpenedByTap(spans[1]!, wordBeside);
    expect(tips.shownTip.value).toBeNull();
    vi.advanceTimersByTime(1000);
    events.wordOpenedByTap(spans[2]!, wordBeside);
    expect(tips.shownTip.value?.tip).toMatchObject({ event: 'phrase', text: 'Hold a word and slide along the line to select a phrase.' });
  });

  it('never show a tip for a gesture already used', async () => {
    vi.useFakeTimers();
    const { tips, events } = await loaded();
    touchThePage();
    tips.tipDone('phrase');
    const { spans, wordBeside } = line(3);
    events.wordOpenedByTap(spans[0]!, wordBeside);
    events.wordOpenedByTap(spans[1]!, wordBeside);
    expect(tips.shownTip.value).toBeNull();
  });

  it('go when the gesture is used, and none come once Help turns them off', async () => {
    const { tips } = await loaded();
    touchThePage();
    tips.offerTip('phrase-again');
    expect(tips.shownTip.value?.tip.event).toBe('ends');
    tips.tipDone('ends');
    expect(tips.shownTip.value).toBeNull();
    tips.turnTipsOff();
    tips.offerTip('neighbours');
    expect(tips.shownTip.value).toBeNull();
    tips.startTipsAgain();
    tips.offerTip('neighbours');
    expect(tips.shownTip.value?.tip.event).toBe('phrase');
  });

  it('are not shown to a reader who saw the first-visit hint they replace', async () => {
    const { tips } = await loaded({ 'hilight-first-hint': 'seen' });
    tips.offerTip('neighbours');
    expect(tips.shownTip.value).toBeNull();
  });

  it('remember across loads which were shown', async () => {
    const first = await loaded();
    first.tips.offerTip('neighbours');
    const second = await loaded({ 'hilight-tips': localStorage.getItem('hilight-tips')! });
    second.tips.offerTip('neighbours');
    expect(second.tips.shownTip.value).toBeNull();
  });

  it('say what a tap does in the box above page one, in the reader’s way', async () => {
    const { tips } = await loaded();
    expect(tips.firstGestureLine('tap-for-meaning')).toBe('Tap a word to see its definition.');
    expect(tips.firstGestureLine('tap-for-level')).toBe('Tap a word to mark it Learning. Tap again to mark it Known.');
  });
});
