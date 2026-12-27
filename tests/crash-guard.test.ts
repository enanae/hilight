import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'hilight-in-use';

/** Web Locks with these other tabs' locks held (their pages still live). */
function stubLocks(liveTabs: string[] = []): void {
  const held = new Set(liveTabs.map((id) => `hilight-tab-${id}`));
  setLocks({
    request: (name: string) => {
      held.add(name);
      return new Promise(() => {});
    },
    query: async () => ({ held: [...held].map((name) => ({ name })) }),
  });
}

function setLocks(locks: unknown): void {
  Object.defineProperty(navigator, 'locks', { value: locks, configurable: true });
}

async function freshGuard() {
  vi.resetModules();
  return import('../src/app/crash-guard');
}

describe('telling that HiLight closed unexpectedly', () => {
  beforeEach(() => localStorage.removeItem(KEY));
  afterEach(() => setLocks(undefined));

  it('finds a tab that was on screen when its page went away, with the language pack it was running', async () => {
    localStorage.setItem(KEY, JSON.stringify({ tabs: { gone: { open: true, holder: { kind: 'pack', language: 'ko' } } }, closedInARow: 0 }));
    stubLocks();
    const guard = await freshGuard();

    expect(await guard.startCrashGuard()).toEqual({ inARow: 1, holder: { kind: 'pack', language: 'ko' } });
    expect(guard.lightVisit.value).toBe(true);
    expect(guard.skipLastBook()).toBe(false);
  });

  it('says nothing of a tab that was put away first, or of another tab still open', async () => {
    localStorage.setItem(KEY, JSON.stringify({ tabs: { away: { open: false }, live: { open: true } }, closedInARow: 0 }));
    stubLocks(['live']);
    const guard = await freshGuard();

    expect(await guard.startCrashGuard()).toBeNull();
    expect(guard.lightVisit.value).toBe(false);
    // The gone tab's record is dropped; the live one and this one stay.
    expect(Object.keys(JSON.parse(localStorage.getItem(KEY)!).tabs)).toHaveLength(2);
  });

  it('opens the start page instead of the book after two unexpected closes in a row', async () => {
    localStorage.setItem(KEY, JSON.stringify({ tabs: { gone: { open: true } }, closedInARow: 1 }));
    stubLocks();
    const guard = await freshGuard();

    expect((await guard.startCrashGuard())?.inARow).toBe(2);
    expect(guard.skipLastBook()).toBe(true);
  });

  it('starts the count again once HiLight is put away as usual', async () => {
    localStorage.setItem(KEY, JSON.stringify({ tabs: { gone: { open: true } }, closedInARow: 1 }));
    stubLocks();
    const guard = await freshGuard();
    await guard.startCrashGuard();
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });

    expect(JSON.parse(localStorage.getItem(KEY)!).closedInARow).toBe(0);
  });

  it('lets the language pack carry on after a close where it got further, and holds it back once it does not', async () => {
    /** One visit: start, let the pack hold the turn (and keep a part of the book, if `further`), then close unexpectedly. */
    const visit = async (further: boolean) => {
      stubLocks();
      const guard = await freshGuard();
      const workers = await import('../src/big-workers');
      const close = await guard.startCrashGuard();
      const seen = { close, light: guard.lightVisit.value, held: workers.packsHeld(), skip: guard.skipLastBook() };
      await workers.takeTurn({ what: { kind: 'pack', language: 'ko' }, sleepNow: () => {} });
      if (further) workers.packProgressed();
      return seen;
    };
    localStorage.setItem(KEY, JSON.stringify({ tabs: {}, closedInARow: 0 }));

    await visit(true);
    // The pack kept more of the book before HiLight closed: it carries on, with nothing held back.
    const second = await visit(true);
    expect(second).toEqual({ close: { inARow: 1, holder: { kind: 'pack', language: 'ko' }, carriedOn: true }, light: false, held: false, skip: false });
    // Again further: it carries on again.
    expect((await visit(false)).close?.carriedOn).toBe(true);
    // That visit got no further: the book opens with the pack held back.
    const held = await visit(false);
    expect(held).toEqual({ close: { inARow: 1, holder: { kind: 'pack', language: 'ko' } }, light: true, held: true, skip: false });
    // A close in a held-back visit, the second in a row, opens the start page.
    expect((await visit(false)).skip).toBe(true);
  });

  it('does not count a close as getting further when the pack kept nothing in that visit', async () => {
    localStorage.setItem(KEY, JSON.stringify({ tabs: { gone: { open: true, holder: { kind: 'pack', language: 'ko' } } }, closedInARow: 0 }));
    stubLocks();
    const guard = await freshGuard();
    const workers = await import('../src/big-workers');

    expect((await guard.startCrashGuard())?.carriedOn).toBeUndefined();
    expect(workers.packsHeld()).toBe(true);
    guard.lightVisit.value = false;
    expect(workers.packsHeld()).toBe(false);
  });

  it('guesses nothing where the browser has no Web Locks', async () => {
    localStorage.setItem(KEY, JSON.stringify({ tabs: { gone: { open: true } }, closedInARow: 0 }));
    setLocks(undefined);
    const guard = await freshGuard();

    expect(await guard.startCrashGuard()).toBeNull();
    expect(guard.lightVisit.value).toBe(false);
  });

  it('names what was running and what is off, in full sentences', async () => {
    const { closeMessage } = await import('../src/app/crash-message');

    expect(closeMessage({ inARow: 1, holder: { kind: 'pack', language: 'ko' } }, 'Book').message).toBe(
      'HiLight closed unexpectedly while the Korean language pack was in use. To use less memory, HiLight has turned the language pack off.',
    );
    expect(closeMessage({ inARow: 1 }, 'Book')).toEqual({
      message: 'HiLight closed unexpectedly. To use less memory, HiLight has turned off language packs and voices.',
      label: 'Turn them back on',
    });
    expect(closeMessage({ inARow: 2 }, 'Harry Potter')).toEqual({
      message: 'HiLight closed unexpectedly twice while you were reading Harry Potter. Your words are saved.',
      label: 'Open the book again',
    });
  });
});

describe('a light visit', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('reads with the device voice, not a built-in one', async () => {
    vi.stubEnv('VITE_VOICES', 'https://voices.example/one/,https://voices.example/two/');
    vi.resetModules();
    const { lightVisit } = await import('../src/app/crash-guard');
    const { listenVoiceChoice } = await import('../src/sound/settings');
    const { usesBuiltIn } = await import('../src/app/listen');
    const { builtInVoice } = await import('../src/voice/voice-table');
    const lang = 'es';
    expect(builtInVoice(lang)).not.toBeNull();
    listenVoiceChoice.value = 'hilight';

    expect(usesBuiltIn(lang)).toBe(true);
    lightVisit.value = true;
    expect(usesBuiltIn(lang)).toBe(false);
  });
});
