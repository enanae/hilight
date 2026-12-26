/** Finding and starting an installed Chrome, headless, with a throwaway profile. */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * The reader's own browsers. Used only when no browser made for tests is found: launching the installed
 * Google Chrome headless makes macOS take that windowless process for "the" Chrome app (the owner could
 * not open Chrome while tests ran), and every launch wakes Chrome's updater, whose helper processes piled
 * up by the hundred and slowed the machine (2026-12-01).
 */
const OWN_BROWSERS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];
const PATH_NAMES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'];

/** "Chrome for Testing" builds that other tools keep in their caches (no updater, not the reader's app), newest first. */
function testBrowsers() {
  const found = [];
  const home = homedir();
  const inApp = ['Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'];
  // This project's own copy (npx @puppeteer/browsers install chrome@stable --path ~/Library/Caches/hilight-chrome-for-testing).
  const own = join(home, 'Library', 'Caches', 'hilight-chrome-for-testing', 'chrome');
  for (const dir of listed(own).sort(byVersion).reverse()) {
    for (const arch of ['chrome-mac-arm64', 'chrome-mac-x64']) found.push(join(own, dir, arch, ...inApp));
  }
  const playwright = join(home, 'Library', 'Caches', 'ms-playwright');
  for (const dir of listed(playwright).filter((name) => /^chromium-\d+$/.test(name)).sort(byNumber).reverse()) {
    for (const arch of ['chrome-mac-arm64', 'chrome-mac', 'chrome-mac-x64']) found.push(join(playwright, dir, arch, ...inApp));
  }
  const puppeteer = join(home, '.cache', 'puppeteer', 'chrome');
  for (const dir of listed(puppeteer).sort().reverse()) {
    for (const arch of ['chrome-mac-arm64', 'chrome-mac-x64']) found.push(join(puppeteer, dir, arch, ...inApp));
  }
  found.push(join('/Applications', ...inApp));
  return found.filter((path) => existsSync(path));
}

const listed = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};
/** Folder names like "mac_arm-158.0.8127.88", by version. */
const byVersion = (a, b) => {
  const parts = (name) => (name.split('-').pop() ?? '').split('.').map(Number);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};
const byNumber = (a, b) => Number(a.replace(/\D+/g, '')) - Number(b.replace(/\D+/g, ''));

let warned = false;

/**
 * The Chrome executable to use: CHROME_PATH; then a Chrome for Testing from a tool's cache; and only then
 * the reader's own Chrome (with a warning, once) or a name on PATH. Null when there is none.
 */
export function findChrome() {
  const fromEnv = process.env.CHROME_PATH;
  if (fromEnv) return existsSync(fromEnv) ? fromEnv : null;
  const forTests = testBrowsers()[0];
  if (forTests) return forTests;
  for (const path of OWN_BROWSERS) {
    if (!existsSync(path)) continue;
    if (!warned) {
      warned = true;
      console.warn(
        `[e2e] No Chrome for Testing found: using ${path}. On macOS this gets in the way of opening Chrome and wakes its updater at every launch. Set CHROME_PATH to a Chrome for Testing to avoid it.`,
      );
    }
    return path;
  }
  for (const name of PATH_NAMES) {
    const found = spawnSync('which', [name], { encoding: 'utf8' });
    const path = found.status === 0 ? found.stdout.trim() : '';
    if (path) return path;
  }
  return null;
}

/**
 * How long Chrome may take to start. Read for the first time from a slow disk, by three runs at once, it wrote its first
 * line after 17 seconds on one of GitHub's machines, and 20 seconds were not enough (25 Dec 2026).
 */
const START_LIMIT_MS = 90_000;

/**
 * Start Chrome headless on a free debugging port. Resolves with the browser's
 * WebSocket URL, read from the "DevTools listening on" line Chrome prints to
 * stderr, and a stop() that kills it and deletes the profile.
 */
export async function launchChrome(executable, { timeout = START_LIMIT_MS } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'hilight-e2e-profile-'));
  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-component-extensions-with-background-pages',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-default-apps',
    // Glic and AnnotatedPageContentExtraction: Chrome's own reading of the page for its AI features lays out every
    // paragraph a long chapter leaves unlaid (content-visibility), a 0.5 s frame at 4× slowdown that no phone has.
    '--disable-features=Translate,OptimizationHints,MediaRouter,AutofillServerCommunication,Glic,AnnotatedPageContentExtraction',
    '--metrics-recording-only',
    '--mute-audio',
    '--password-store=basic',
    '--use-mock-keychain',
    // The same speed in a background tab as in front: timers and frames are not throttled.
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    'about:blank',
  ];
  const child = spawn(executable, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`Chrome did not report a DevTools port within ${timeout} ms.\n${stderr}`));
    }, timeout);
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      const match = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited (code ${code}) before it was ready.\n${stderr}`));
    });
  });
  // Keep reading so that a full pipe never blocks Chrome.
  child.stderr.removeAllListeners('data');
  child.stderr.resume();

  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
      await exited;
      clearTimeout(timer);
    }
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  };
  /** Synchronous last resort for process exit handlers. */
  const kill = () => {
    if (child.exitCode === null) child.kill('SIGKILL');
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      // Left in the temp folder; the OS cleans it.
    }
  };
  return { url, stop, kill, profile, pid: child.pid };
}
