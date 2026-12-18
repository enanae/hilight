import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/app/device-kind', async (original) => ({ ...(await original<typeof import('../src/app/device-kind')>()), thisDevice: () => 'iPhone', sendsCopies: () => true }));

import { saveCopy } from '../src/app/backup';

describe('sending a backup from a phone', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shares the file alone, so Save to Files keeps no stray text file beside it', async () => {
    const share = vi.fn(async () => {});
    Object.assign(navigator, { share, canShare: () => true });
    await saveCopy();
    expect(share).toHaveBeenCalledTimes(1);
    const data = (share.mock.calls[0] as unknown[])[0] as ShareData;
    expect(Object.keys(data)).toEqual(['files']);
    expect(data.files?.[0]?.name).toMatch(/\.json$/);
  });
});
