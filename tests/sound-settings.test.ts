import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  localStorage.clear();
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe('sound settings', () => {
  it('start with sounds off and vibration on for a new reader', async () => {
    const { soundsOn, vibrationOn } = await import('../src/sound/settings');
    expect(soundsOn.value).toBe(false);
    expect(vibrationOn.value).toBe(true);
  });

  it('keep what the reader chose', async () => {
    const first = await import('../src/sound/settings');
    first.soundsOn.value = true;
    first.vibrationOn.value = false;
    vi.resetModules();
    const again = await import('../src/sound/settings');
    expect(again.soundsOn.value).toBe(true);
    expect(again.vibrationOn.value).toBe(false);
  });
});

describe('vibration', () => {
  it('uses the Vibration API with the pattern where there is one', async () => {
    const api = vi.fn();
    vi.stubGlobal('navigator', { ...navigator, vibrate: api, userAgent: 'Android', maxTouchPoints: 5 });
    const { canVibrate, vibrate } = await import('../src/sound/vibration');
    expect(canVibrate()).toBe(true);
    vibrate([12, 70, 30]);
    expect(api).toHaveBeenCalledWith([12, 70, 30]);
  });

  it('is not offered on a computer with no touch screen, though its browser has the Vibration API', async () => {
    vi.stubGlobal('navigator', { ...navigator, vibrate: vi.fn(), userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', maxTouchPoints: 0 });
    const { canVibrate } = await import('../src/sound/vibration');
    expect(canVibrate()).toBe(false);
  });

  it('on an iPhone toggles a hidden switch for the system tick, and leaves nothing behind', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 });
    const { canVibrate, vibrate } = await import('../src/sound/vibration');
    const clicks: HTMLElement[] = [];
    const record = (event: Event) => clicks.push(event.target as HTMLElement);
    document.addEventListener('click', record, true);
    expect(canVibrate()).toBe(true);
    vibrate([12, 70, 30]);
    document.removeEventListener('click', record, true);
    expect(clicks.some((el) => el.tagName === 'LABEL')).toBe(true);
    expect(document.querySelector('input[switch]')).toBeNull();
  });

  it('is not offered on a computer', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)', maxTouchPoints: 0 });
    const { canVibrate } = await import('../src/sound/vibration');
    expect(canVibrate()).toBe(false);
  });
});
