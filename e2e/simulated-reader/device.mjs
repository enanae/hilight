/** One reader's device with HiLight on it: opened, closed and opened again, with its own storage, clock and signal. */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PAGE_HELPERS } from '../lib/page.mjs';
import { appDownload, isAppDownload } from './app-downloads.mjs';
import { Finger, Mouse } from './input.mjs';
import { ScreenWatch } from './screen-watch.mjs';
import { contextOptions, playwright, setupNamed } from './setups.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Runs in the page before the app: the reader's languages and settings, and an app on the Home Screen. */
function beforeTheApp({ language, theme, settings, standalone }) {
  Object.defineProperty(navigator, 'languages', { get: () => ['en-GB', language] });
  try {
    const stored = { ...(theme === 'sepia' ? { 'hilight-theme': 'sepia' } : {}), ...settings };
    for (const [key, value] of Object.entries(stored)) if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
  } catch {
    // A page without storage (about:blank).
  }
  if (!standalone) return;
  Object.defineProperty(navigator, 'standalone', { get: () => true });
  const original = window.matchMedia.bind(window);
  window.matchMedia = (query) => {
    if (!/display-mode/.test(query)) return original(query);
    return { matches: /standalone/.test(query), media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false };
  };
}

/**
 * Takes away Chrome's own translator. An iPhone has none, and in the test browser it never answers: HiLight waited for it,
 * and a marked phrase said "Looking up…" for ever (28 Dec 2026).
 */
function withoutTheBrowsersTranslator() {
  delete globalThis.Translator;
}

/** A saved browser's storage, for HiLight at `app`: storage belongs to an address, and each version has its own. */
function storageAt(file, app) {
  const state = JSON.parse(readFileSync(file, 'utf8'));
  return { ...state, origins: state.origins.map((stored) => ({ ...stored, origin: new URL(app).origin })) };
}

export class Device {
  /**
   * @param {{ app: string, setup: string, language: string, theme?: string, settings?: object, storage?: string,
   *   date?: string, invented?: import('./invented-words.mjs').InventedWords, reducedMotion?: boolean, moreContrast?: boolean, files: string,
   *   dictionary: import('./dictionary.mjs').ReaderDictionary, onTrouble: (text: string) => void }} options
   *   `files` is the folder of the files on the device: the reader's own, and those the app saves.
   */
  static async open(options) {
    const device = new Device(options);
    const { engine, standalone, screen } = device.setup;
    mkdirSync(options.files, { recursive: true });
    device.browser = await playwright()[engine].launch({ env: options.invented?.environment });
    device.context = await device.browser.newContext(contextOptions(device.setup, { ...options, storage: options.storage && storageAt(options.storage, options.app) }));
    device.touch = Boolean(screen.hasTouch);
    await device.context.route('**/*', (route) => device.answer(route));
    await device.context.addInitScript(PAGE_HELPERS);
    const { language, theme, settings = {} } = options;
    await device.context.addInitScript(withoutTheBrowsersTranslator);
    await device.context.addInitScript(beforeTheApp, { language, theme, settings, standalone });
    if (options.date) await device.setClock(new Date(options.date));
    await device.openApp();
    return device;
  }

  constructor(options) {
    this.options = options;
    this.setup = setupNamed(options.setup);
    this.hasSignal = true;
    this.hasOwnClock = false;
  }

  async answer(route) {
    const url = new URL(route.request().url());
    if (url.origin === new URL(this.options.app).origin || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (!this.hasSignal) return route.abort('internetdisconnected');
    if (isAppDownload(url)) return this.answerDownload(route, url);
    if (url.hostname !== 'en.wiktionary.org') return route.abort('blockedbyclient');
    const { status, body } = await this.options.dictionary.answer(url.href);
    // The page may have been closed meanwhile.
    return route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body }).catch(() => {});
  }

  async answerDownload(route, url) {
    const { status, body } = await appDownload(url).catch(() => ({ status: 503, body: '' }));
    return route.fulfill({ status, headers: { 'Access-Control-Allow-Origin': '*' }, body }).catch(() => {});
  }

  async openApp() {
    this.page = await this.context.newPage();
    this.page.on('download', (download) => void download.saveAs(join(this.options.files, download.suggestedFilename())).catch(() => {}));
    this.page.on('pageerror', (error) => this.options.onTrouble(`error in the page: ${error.message}`));
    this.page.on('crash', () => this.options.onTrouble('the page crashed'));
    await this.page.goto(this.options.app, { waitUntil: 'load' });
    this.pointer = this.touch ? new Finger(await this.context.newCDPSession(this.page)) : new Mouse(this.page.mouse);
    this.watch = await ScreenWatch.start(this.page);
  }

  async closeApp() {
    await this.watch.stop();
    await this.page.close();
  }

  async reopen() {
    await this.closeApp();
    await this.openApp();
  }

  /** The app is closed, `days` pass on the device's clock, and it is opened again. */
  async later(days) {
    const now = await this.now();
    await this.closeApp();
    await this.setClock(new Date(now + days * DAY_MS));
    await this.openApp();
  }

  /** What the device's clock says, in milliseconds. */
  now() {
    return this.page.evaluate(() => Date.now());
  }

  /** The clock runs on from there. */
  async setClock(time) {
    if (this.hasOwnClock) return this.context.clock.setSystemTime(time);
    await this.context.clock.install({ time });
    this.hasOwnClock = true;
  }

  async setSignal(on) {
    this.hasSignal = on;
    await this.context.setOffline(!on);
  }

  /** Everything the site stored is cleared, as Safari does after seven days without a visit. */
  async wipe() {
    await this.page.evaluate(async () => {
      localStorage.clear();
      sessionStorage.clear();
      for (const db of await indexedDB.databases()) indexedDB.deleteDatabase(db.name);
      for (const key of await caches.keys()) await caches.delete(key);
      for (const registration of (await navigator.serviceWorker?.getRegistrations()) ?? []) await registration.unregister();
    });
    await this.closeApp();
    await this.context.clearCookies();
    await this.openApp();
  }

  /**
   * The browser's storage in a file, for a later session or a second device. Saved while the app is closed: otherwise
   * the app would say there that it closed unexpectedly.
   */
  async saveState(path) {
    await this.closeApp();
    await this.context.storageState({ path, indexedDB: true });
    await this.openApp();
  }

  async close() {
    await this.browser.close();
  }
}
