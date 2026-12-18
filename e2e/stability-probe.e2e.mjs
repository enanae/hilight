/**
 * The stability probe: the surprise probe's tasks again, watched for what a reader sees as unsteady (lib/stability.mjs:
 * small nudges, bounces, text changing size, things that blink) and filmed, so that flashes can be found in the
 * pictures too. A measuring run, not a test:
 *
 *   node e2e/run.mjs --files=stability-probe.e2e.mjs stability-probe
 *
 * Writes <size>.json (what the watch found, per task) and frames/<size>/<task>/*.jpg with frames.json into
 * $STABILITY_OUT (default e2e/.artifacts/stability/). tools/flash-frames.py reads the frames for flashes.
 * The phone runs in the dark theme (a light flash shows most there), the laptop in the light one.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openFullReader, closeAll, PHONE, LAPTOP } from './lib/full-reader.mjs';
import { installSurpriseWatch, Surprise } from './lib/surprise.mjs';
import { installStabilityWatch, startWatching, takeWatch, findWobbles } from './lib/stability.mjs';
import { tasks } from './surprise-probe.e2e.mjs';

export const onlyWhenNamed = true;
export const timeouts = { phone: 1_800_000, laptop: 1_800_000 };

const OUT = process.env.STABILITY_OUT ?? join(import.meta.dirname, '.artifacts', 'stability');
const PHONE_SLOWDOWN = Number(process.env.STABILITY_SLOWDOWN ?? 4);

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

/** Film the page: every frame the browser draws, with its time, into `dir` while `into` is set. */
function film(page) {
  const state = { dir: null, frames: [] };
  page.session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    page.session.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    if (!state.dir) return;
    const file = `${String(state.frames.length).padStart(4, '0')}.jpg`;
    writeFileSync(join(state.dir, file), Buffer.from(data, 'base64'));
    state.frames.push({ file, t: metadata.timestamp * 1000 });
  });
  return state;
}

async function probe(ctx, size, label, theme) {
  const phone = size === PHONE;
  const page = await openFullReader(ctx, {
    ...size,
    motion: true,
    before: async (p) => {
      await installSurpriseWatch(p);
      await installStabilityWatch(p);
    },
  });
  await page.evaluate((t) => localStorage.setItem('hilight-theme', t), theme);
  await page.reload({ timeout: 30_000 });
  await page.waitForBook({ timeout: 30_000 });
  await page.settled({ atLeast: 1500, timeout: 10_000 });
  if (phone && PHONE_SLOWDOWN > 1) await page.session.send('Emulation.setCPUThrottlingRate', { rate: PHONE_SLOWDOWN });
  const camera = film(page);
  await page.session.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: size.width, maxHeight: size.height, everyNthFrame: 1 });
  const s = new Surprise(page, label);
  const results = [];
  const only = process.env.STABILITY_ONLY ? new RegExp(process.env.STABILITY_ONLY, 'i') : null;
  for (const t of tasks(phone).filter((x) => !only || only.test(x.name))) {
    const dir = join(OUT, 'frames', label, slug(t.name));
    mkdirSync(dir, { recursive: true });
    await startWatching(page);
    await takeWatch(page);
    camera.dir = dir;
    camera.frames = [];
    const origin = await page.evaluate(() => performance.timeOrigin);
    const started = Date.now();
    const done = await s.run(t.name, { allow: t.allow }, (p) => t.body(p, page), () => closeAll(page));
    const endT = await page.evaluate(() => performance.now());
    const watched = await takeWatch(page);
    camera.dir = null;
    const wobbles = findWobbles(watched, endT);
    const presses = await page.evaluate(() => (window.__surprise?.events ?? []).filter((e) => e.name === 'pointerdown' || e.name === 'keydown' || e.name === 'click').map((e) => e.t));
    writeFileSync(join(dir, 'frames.json'), JSON.stringify({ origin, frames: camera.frames, presses }, null, 1));
    writeFileSync(join(dir, 'watch.json'), JSON.stringify(watched));
    const kinds = {};
    for (const w of wobbles) kinds[w.kind] = (kinds[w.kind] ?? 0) + 1;
    console.log(
      `STABILITY ${label} | ${t.name} | ${JSON.stringify(kinds)} | frames ${watched.frames}, watch ${Math.round(watched.frameCost)} ms, film ${camera.frames.length}${done.error ? ` | ERROR ${done.error}` : ''} | ${((Date.now() - started) / 1000).toFixed(1)} s`,
    );
    results.push({ task: t.name, error: done.error, origin, wobbles, pauses: done.pause, jumps: done.jump, moved: done.moved });
  }
  await page.session.send('Page.stopScreencast');
  writeFileSync(join(OUT, `${label}.json`), JSON.stringify(results, null, 1));
}

export async function phone(ctx) {
  await probe(ctx, PHONE, 'phone', 'dark');
}

export async function laptop(ctx) {
  await probe(ctx, LAPTOP, 'laptop', 'light');
}
