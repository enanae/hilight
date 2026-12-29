/**
 * The server's side of openings.js: opens HiLight from its icon on the Home Screen again and again, and pictures what
 * is on the screen at each step of an opening. A step lasts only a moment, so the files it waits for are held back until
 * its picture is taken: the page itself (iOS shows its launch picture), the app's script (index.html's own frame) and the
 * reading screen's code (the app's loading page). Then one opening at full speed is filmed.
 */
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The simulator draws some seconds behind the page. */
const DRAWN_MS = 6000;
/** A hosted Mac can stand still for half a minute. */
const LONGEST_STEP_MS = 60_000;
const FINISHED_MS = 15_000;
const LINE = 100_000;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** The files an opening waits for, in the order of its steps, each with the name of the picture taken while it is held. */
const HELD = [
  { step: '1-launch-picture', file: /^\/hilight\/(index\.html)?$/ },
  { step: '2-before-the-script', file: /\/assets\/index-[^/]*\.js$/ },
  { step: '3-loading-page', file: /\/assets\/reading-part-[^/]*\.js$/ },
];

const run = (command, ...args) =>
  new Promise((done) => {
    execFile(command, args, { encoding: 'utf8', timeout: 90_000 }, (error, out) => {
      if (error) console.log(`FAILED ${command} ${args.join(' ')}: ${error.message}`);
      done(error ? '' : out);
    });
  });

export function openingsIn(out, { hand, serve, report }) {
  const doors = HELD.map(({ step, file }) => ({ step, file, held: null, asked: null }));

  function hold(door) {
    let open;
    door.asked = new Promise((done) => (door.ask = done));
    door.held = new Promise((done) => (open = done));
    door.open = () => {
      door.held = null;
      open();
    };
  }

  const picture = (name) => run('xcrun', 'simctl', 'io', 'booted', 'screenshot', join(out, `${name}.png`));

  /** Closes HiLight as an app of its own: iOS runs those of the Home Screen in an app with "web" in its name. */
  async function closeHomeScreenApp() {
    const running = await run('xcrun', 'simctl', 'spawn', 'booted', 'launchctl', 'list');
    const apps = [...running.matchAll(/UIKitApplication:([\w.-]+)/g)].map(([, name]) => name);
    console.log(`RUNNING ${apps.join(' ')}`);
    for (const app of apps.filter((name) => /web/i.test(name))) await run('xcrun', 'simctl', 'terminate', 'booted', app);
  }

  async function openFromIcon() {
    await closeHomeScreenApp();
    await wait(3000);
    const answer = await hand.ask({ action: 'open-icon' });
    if (!answer.ok) throw new Error(answer.error);
  }

  async function pictures(name) {
    doors.forEach(hold);
    await openFromIcon();
    for (const door of doors) {
      // Asked for its file, the phone has come to this step: without that, HiLight was only brought back to the front.
      const reached = await Promise.race([door.asked.then(() => true), wait(LONGEST_STEP_MS)]);
      if (!reached) throw new Error(`${name}: the phone never asked for the file of ${door.step}`);
      await wait(DRAWN_MS);
      await picture(`${name}-${door.step}`);
      door.open();
    }
    await wait(FINISHED_MS);
    await picture(`${name}-4-finished`);
  }

  async function film(name) {
    const path = join(out, `${name}.mp4`);
    const recorder = spawn('xcrun', ['simctl', 'io', 'booted', 'recordVideo', '--codec=h264', '--force', path]);
    // It records some seconds after it is started, and says so.
    await Promise.race([new Promise((done) => recorder.stderr.on('data', (text) => String(text).includes('started') && done())), wait(30_000)]);
    await openFromIcon();
    await wait(DRAWN_MS);
    const ended = new Promise((done) => recorder.on('exit', done));
    recorder.kill('SIGINT');
    await Promise.race([ended, wait(30_000)]);
    await run('avconvert', '--source', path, '--output', `${path}.small.mp4`, '--preset', 'Preset1280x720', '--replace');
    print(name, existsSync(`${path}.small.mp4`) ? `${path}.small.mp4` : path);
  }

  /** The film in the log, as the workflow puts the pictures there; in numbered lines, as GitHub may lose one. */
  function print(name, path) {
    if (!existsSync(path)) return console.log(`NO FILM ${name}`);
    const lines = readFileSync(path).toString('base64').match(new RegExp(`.{1,${LINE}}`, 'g')) ?? [];
    lines.forEach((line, i) => console.log(`FILM ${name} ${i + 1}/${lines.length} ${line}`));
  }

  /** `versions`: the first is the one HiLight was put on the Home Screen from. */
  async function walk(versions) {
    try {
      for (const { name, version } of versions) {
        serve(version);
        await pictures(name);
        await film(name);
      }
      await hand.ask({ action: 'end' });
      report({ step: 'done', faults: [] });
    } catch (error) {
      await picture('stopped');
      report({ step: 'error', faults: [`not reached: ${error.message}`] });
    }
  }

  return {
    walk,
    /** The phone's own light or dark, by which iOS picks a launch picture. */
    appearance: (look) => run('xcrun', 'simctl', 'ui', 'booted', 'appearance', look),
    /** Resolves when the file may be sent. */
    letThrough: async (path) => {
      const door = doors.find(({ file }) => file.test(path));
      door?.ask?.();
      await door?.held;
    },
  };
}
