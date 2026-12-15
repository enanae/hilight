// @vitest-environment node
// On an iPhone or iPad the Home Screen app keeps storage apart from Safari's; HiLight tells which of the two it runs in.
import { describe, expect, it } from 'vitest';
import { homeScreenPlace } from '../src/app/home-screen';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

describe('where HiLight runs', () => {
  it('a Safari tab on an iPhone', () => {
    expect(homeScreenPlace({ userAgent: IPHONE, maxTouchPoints: 5, standalone: false, displayStandalone: false })).toBe('ios-browser');
  });

  it('the Home Screen app on an iPhone, by Safari’s flag or by the display mode', () => {
    expect(homeScreenPlace({ userAgent: IPHONE, maxTouchPoints: 5, standalone: true, displayStandalone: false })).toBe('ios-home-screen');
    expect(homeScreenPlace({ userAgent: IPHONE, maxTouchPoints: 5, displayStandalone: true })).toBe('ios-home-screen');
  });

  it('an iPad that calls itself a Mac is told apart from a Mac by its touch screen', () => {
    expect(homeScreenPlace({ userAgent: IPAD_AS_MAC, maxTouchPoints: 5, standalone: false, displayStandalone: false })).toBe('ios-browser');
    expect(homeScreenPlace({ userAgent: IPAD_AS_MAC, maxTouchPoints: 0, displayStandalone: false })).toBe('elsewhere');
  });

  it('an installed app on Android shares the browser’s storage, so it is elsewhere', () => {
    expect(homeScreenPlace({ userAgent: ANDROID, maxTouchPoints: 5, displayStandalone: true })).toBe('elsewhere');
  });
});
