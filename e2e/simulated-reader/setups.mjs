/**
 * The devices a simulated reader can hold. Chromium stands in for the phones and tablets (their sizes, and touch); the
 * laptop's Safari and Firefox need Playwright's WebKit and Firefox, which the cloud does not have.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
/** The machine's own Playwright, asked for only when a browser is needed: it is not among the app's packages. */
export const playwright = () => require('playwright');

export const SETUPS = {
  // `phone` names the device in tools/thumb/phones.mjs, for the devices whose size the thumb and eye simulations know.
  'iphone-se': { device: 'iPhone SE (3rd gen)' },
  'iphone-15': { device: 'iPhone 15', phone: 'usual' },
  'iphone-pro-max-landscape': { device: 'iPhone 15 Pro Max landscape' },
  // Added to the Home Screen, the app has the whole screen: no Safari bars.
  'iphone-home-screen': { device: 'iPhone 15', phone: 'usual', standalone: true, viewport: { width: 393, height: 852 } },
  'ipad-portrait': { device: 'iPad (gen 11)' },
  'ipad-home-screen': { device: 'iPad (gen 11)', standalone: true },
  android: { device: 'Pixel 7' },
  'laptop-chrome': { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  'laptop-safari': { engine: 'webkit', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  'laptop-firefox': { engine: 'firefox', viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
};

function describedAs(name) {
  if (!Object.hasOwn(SETUPS, name)) throw new Error(`unknown setup ${name}: one of ${Object.keys(SETUPS).join(', ')}`);
  return SETUPS[name];
}

/** Which phone the simulations take the device for, and how HiLight was opened on it. Needs no browser. */
export function phoneOf(name) {
  const { phone = null, standalone = false } = describedAs(name);
  return { phone, opened: standalone ? 'home' : 'browser' };
}

export function setupNamed(name) {
  const { engine = 'chromium', standalone = false, device, phone = null, ...screen } = describedAs(name);
  return { engine, standalone, phone, screen: device ? { ...playwright().devices[device], ...screen } : screen };
}

/** A browser context as that device has it, for a reader whose device is in English and who learns `language`. */
export function contextOptions({ screen }, { language, theme = 'light', reducedMotion = false, moreContrast = false, storage }) {
  return {
    ...screen,
    ...(storage ? { storageState: storage } : {}),
    deviceScaleFactor: 1,
    locale: 'en-GB',
    colorScheme: theme === 'dark' ? 'dark' : 'light',
    extraHTTPHeaders: { 'Accept-Language': `en-GB,${language};q=0.9` },
    reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
    contrast: moreContrast ? 'more' : 'no-preference',
  };
}
