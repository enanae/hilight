/** Vite's preview server for a finished build, as the browser tests and the simulated readers' device use it. */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = '/hilight/';

export function viteBin() {
  const bin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!existsSync(bin)) throw new Error('node_modules/vite is missing: run npm install first.');
  return bin;
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolvePort(port));
    });
  });
}

const PORT_TRIES = 5;
const START_MS = 20_000;
/** What Vite writes once it listens itself. */
const LISTENS = /Local/;

/**
 * vite preview on a port that was free at the first start(), which also gives `url` and `origin`; start() can be called
 * again after stop(), on the same port. A port is free only until someone takes it: two runs side by side were given the
 * same one, the second served its pages from the first one's server, and lost them when that was stopped (28 Dec 2026).
 * So a server counts as started only when its own Vite listens, and another port is tried when Vite could not have it.
 */
export function previewServer(outDir, { pickPort = freePort } = {}) {
  let child = null;
  let port = null;

  /** Whether Vite listens on `at`: false when it ended without. */
  async function listensOn(at) {
    // --bypass-lock: the runs of --jobs each serve their own copy of the build at once.
    child = spawn(process.execPath, [viteBin(), 'preview', '--outDir', outDir, '--port', String(at), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const vite = child;
    let output = '';
    vite.stdout.on('data', (d) => (output += d));
    vite.stderr.on('data', (d) => (output += d));
    const deadline = Date.now() + START_MS;
    for (;;) {
      if (vite.exitCode !== null) {
        child = null;
        if (/already in use/.test(output)) return false;
        throw new Error(`vite preview exited:\n${output}`);
      }
      if (LISTENS.test(output) && (await fetch(`http://127.0.0.1:${at}${BASE}`).then((r) => r.ok, () => false))) return true;
      if (Date.now() > deadline) throw new Error(`vite preview did not answer on port ${at}:\n${output}`);
      await sleep(100);
    }
  }

  const server = {
    get url() {
      return `${server.origin}${BASE}`;
    },
    get origin() {
      if (port === null) throw new Error('The preview server has no address before its first start().');
      return `http://127.0.0.1:${port}`;
    },
    get running() {
      return child !== null;
    },
    async start() {
      if (child) return;
      for (let tries = 0; tries < PORT_TRIES; tries++) {
        const at = port ?? (await pickPort());
        if (await listensOn(at)) {
          port = at;
          return;
        }
      }
      throw new Error(`vite preview found its port taken ${PORT_TRIES} times${port === null ? '' : `: ${port}, which it had before`}`);
    },
    async stop() {
      if (!child) return;
      const stopping = child;
      child = null;
      if (stopping.exitCode !== null) return;
      const exited = new Promise((r) => stopping.once('exit', r));
      stopping.kill('SIGTERM');
      const timer = setTimeout(() => stopping.kill('SIGKILL'), 3000);
      await exited;
      clearTimeout(timer);
    },
    kill() {
      if (child && child.exitCode === null) child.kill('SIGKILL');
    },
  };
  return server;
}
