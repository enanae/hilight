/** Finding and starting an installed Chrome, headless, with a throwaway profile. */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MAC_PATHS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];
const PATH_NAMES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'];

/** The Chrome executable to use: CHROME_PATH, then the usual macOS places, then names on PATH. Null when there is none. */
export function findChrome() {
  const fromEnv = process.env.CHROME_PATH;
  if (fromEnv) return existsSync(fromEnv) ? fromEnv : null;
  for (const path of MAC_PATHS) if (existsSync(path)) return path;
  for (const name of PATH_NAMES) {
    const found = spawnSync('which', [name], { encoding: 'utf8' });
    const path = found.status === 0 ? found.stdout.trim() : '';
    if (path) return path;
  }
  return null;
}

/**
 * Start Chrome headless on a free debugging port. Resolves with the browser's
 * WebSocket URL, read from the "DevTools listening on" line Chrome prints to
 * stderr, and a stop() that kills it and deletes the profile.
 */
export async function launchChrome(executable, { timeout = 20_000 } = {}) {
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
    '--disable-features=Translate,OptimizationHints,MediaRouter,AutofillServerCommunication',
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
    const timer = setTimeout(() => reject(new Error(`Chrome did not report a DevTools port within ${timeout} ms.\n${stderr}`)), timeout);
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
  return { url, stop, kill, profile };
}
