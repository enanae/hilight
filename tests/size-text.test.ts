// Sizes in Settings › Data, as a reader reads them (design check, 17 Dec: "about 10737 MB more").
import { describe, expect, it } from 'vitest';
import { sizeText } from '../src/app/components/settings/DataPage';

describe('sizeText', () => {
  it('says kilobytes, megabytes and gigabytes', () => {
    expect(sizeText(7_000)).toBe('7\u00a0KB');
    expect(sizeText(6_300_000)).toBe('6.3\u00a0MB');
    expect(sizeText(240_000_000)).toBe('240\u00a0MB');
    expect(sizeText(2_500_000_000)).toBe('2.5\u00a0GB');
    expect(sizeText(10_737_000_000)).toBe('11\u00a0GB');
  });
});
