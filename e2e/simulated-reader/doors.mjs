/**
 * Two addresses for one session. The reader's takes what a person can do with a device and look at. The experimenter's
 * sets the scene (days that pass, no signal), and can look inside the app, but not while the reader is at work: then
 * nothing may be known that the reader could not have seen.
 */
import { createServer } from 'node:http';
import { savedWords } from './in-page.mjs';

const GUIDE = `This is your device. Open these addresses to use it; x and y are counted from the top left corner of the screen.
Look at the pictures you get back after every step, in order: they are what you see.

/look                       look at the screen
/zoom?x=&y=&w=&h=           look closer at a part of it
/tap?x=&y=                  tap (a click on a laptop)
/hold?x=&y=&ms=700          press, hold still, and lift
/slide?x1=&y1=&x2=&y2=      put a finger down, move it at once, and lift (on a laptop: drag)
/holdslide?x1=&y1=&x2=&y2=  hold still for half a second, then move
/down?x=&y=  /move?x=&y=  /up    the same in steps, with the finger still down in between
/rightclick?x=&y=           on a laptop
/scroll?dy=400              scroll down; a number below zero scrolls up. x and y choose the place
/type?text=                 type, after tapping where you want to type
/key?name=Enter             one key: Enter, Escape, Tab, ArrowRight, a letter, Shift+Tab
/reopen                     close HiLight and open it again
/files                      the files on this device
/choosefile?x=&y=&name=     tap a button that asks for a file, and choose the file with that name
/say?text=                  say aloud what you think, expect or wonder
/remember?text=             what you would still know in a few days: one or two sentences, as people remember things
/task?n=1&note=             say that you start with a task
/next                       go on to the other version, when you were told there are two
/done                       say that you are finished
`;

/** What the reader is told first. Someone who comes back has nothing from last time but their own note. */
export function readerGuide(lastTime) {
  if (!lastTime) return GUIDE;
  const ago = lastTime.days === 1 ? 'yesterday' : `${lastTime.days} days ago`;
  const note = lastTime.note ? `This is what you still know from then: "${lastTime.note}"` : 'You do not remember anything in particular.';
  return `You last used HiLight ${ago}. ${note}\n\n${GUIDE}`;
}

const asNumber = (text) => (/^-?\d+(\.\d+)?$/.test(text) ? Number(text) : text);
/** Typed text and names stay as they were written: "007" is not 7. */
const TEXTS = new Set(['text', 'name', 'note', 'path', 'js']);

/** An HTTP server that answers each path with the function of that name. */
function serve(port, answers) {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const query = Object.fromEntries([...url.searchParams].map(([key, value]) => [key, TEXTS.has(key) ? value : asNumber(value)]));
    const name = url.pathname.slice(1);
    const reply = (status, body) => {
      response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(`${typeof body === 'string' ? body : JSON.stringify(body, null, 1)}\n`);
    };
    if (!Object.hasOwn(answers, name)) return reply(404, 'There is nothing here.');
    try {
      reply(200, (await answers[name](query)) ?? 'ok');
    } catch (error) {
      reply(500, String(error.message ?? error).split('\n')[0]);
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

export function openReaderDoor(session, port) {
  const presses = Object.fromEntries(Object.keys(session.hands).map((name) => [name, (q) => session.press(name, q)]));
  return serve(port, {
    '': () => readerGuide(session.options.lastTime),
    ...presses,
    look: () => session.takePicture(),
    zoom: ({ x, y, w, h }) => session.takePicture({ x, y, width: w, height: h }),
    files: () => session.files().join('\n') || 'There are no files on this device.',
    say: ({ text }) => void session.say(text),
    remember: ({ text }) => void session.remember(text),
    task: ({ n, note = '' }) => session.startTask(n, note),
    next: () => session.nextVersion(),
    done: () => session.done().then(() => 'Thank you.'),
  });
}

export function openExperimenterDoor(session, port) {
  const { options } = session;
  const notWhileReading = (look) => (q) => {
    if (session.isRunning) throw new Error('the reader is at work; ask again after /done');
    return look(q);
  };
  return serve(port, {
    state: notWhileReading(() => savedWords(session.device.page)),
    eval: notWhileReading(({ js }) => session.device.page.evaluate(js).then((value) => JSON.stringify(value) ?? 'undefined')),
    info: () => ({ setup: options.setup, language: options.language, version: session.version, task: session.task, record: options.record, pictures: session.pictures }),
    clock: () => session.device.page.evaluate(() => new Date().toString()),
    later: ({ days = 1 }) => session.device.later(days).then(() => session.note({ action: 'days pass', days })),
    network: ({ on }) => session.device.setSignal(on === 1).then(() => session.note({ action: 'signal', on: on === 1 })),
    wipe: () => session.device.wipe().then(() => session.note({ action: 'storage cleared' })),
    savestate: ({ path }) => session.device.saveState(path).then(() => `saved ${path}`),
  });
}
