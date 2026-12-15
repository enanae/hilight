import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The module keeps the reader's choice in a signal read at load: each test loads it fresh. */
async function load() {
  vi.resetModules();
  return import('../src/app/visit-count');
}

function onHost(hostname: string): void {
  vi.stubGlobal('location', { ...window.location, hostname });
}

describe('the visit count', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    fetchMock = vi.fn(() => Promise.resolve(new Response(null)));
    vi.stubGlobal('fetch', fetchMock);
    onHost('enanae.github.io');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true });
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: undefined, configurable: true });
  });

  it('sends one fixed path with no cookie, no referrer and nothing else', async () => {
    const { countVisit, VISIT_COUNT_URL } = await load();
    await countVisit('2026-12-03');
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(VISIT_COUNT_URL);
    expect(new URL(url).searchParams.toString()).toBe('p=%2Fvisit');
    expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'no-cors' });
  });

  it('counts a device at most once a day', async () => {
    const { countVisit } = await load();
    await countVisit('2026-12-03');
    await countVisit('2026-12-03');
    await countVisit('2026-12-04');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('tries again on the next start when the count could not be sent', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('offline')));
    const { countVisit } = await load();
    await countVisit('2026-12-03');
    await countVisit('2026-12-03');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends nothing when the browser asks not to be tracked (Do Not Track)', async () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true });
    const { countVisit } = await load();
    await countVisit('2026-12-03');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends nothing when the browser asks not to be tracked (Global Privacy Control)', async () => {
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true });
    const { countVisit } = await load();
    await countVisit('2026-12-03');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends nothing once the reader turns it off, and keeps that choice', async () => {
    let module = await load();
    module.setVisitCount(false);
    module = await load();
    expect(module.visitCountOn.value).toBe(false);
    await module.countVisit('2026-12-03');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends nothing anywhere but the published site', async () => {
    onHost('localhost');
    const { countVisit } = await load();
    await countVisit('2026-12-03');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
