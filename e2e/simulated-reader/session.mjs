/**
 * A reader's session: what they do on the device, told back to them as they would notice it, and recorded for whoever
 * runs the test. The reader gets the pictures and how long the screen took. The record also has what was pressed, how
 * the text moved, the saved words at each task, errors in the page, and what stood on the screen (scenes.mjs).
 */
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Device } from './device.mjs';
import { putAway } from './coming-back.mjs';
import { afterPress, beforePress, savedWords, saysWait } from './in-page.mjs';
import { sceneOfPress, SceneFile } from './scenes.mjs';

export const HOLD_MS = 700;
/** Held this long, a finger that then moves chooses a phrase and does not scroll. */
export const HOLD_BEFORE_SLIDE_MS = 550;
export const SCROLL_PX = 400;
const TYPING_MS = 30;
const CHOOSE_FILE_MS = 5_000;

/** Quicker than this looks like no wait at all. */
const AT_ONCE_MS = 100;
const waited = (ms) => (ms < AT_ONCE_MS ? 'at once' : `after ${(ms / 1000).toFixed(1)} seconds`);

/** What a person would say the screen did after their press, with the pictures of it. */
export function toldToReader({ changedAfterMs, stillAfterMs, still, pictures }, paths) {
  if (changedAfterMs === null) return `Nothing on the screen changed.\n${paths[0]}  (now)`;
  let change = `The screen changed ${waited(changedAfterMs)}`;
  if (!still) change += ', and is still moving';
  else if (stillAfterMs - Math.max(0, changedAfterMs) >= AT_ONCE_MS) change = `The screen began to change ${waited(changedAfterMs)}, and stood still ${waited(stillAfterMs)}`;
  const shown = paths.map((path, i) => `${path}  (${i === paths.length - 1 ? 'now' : `seen ${waited(pictures[i].ms)}`})`);
  return [`${change}.`, ...shown].join('\n');
}

export class Session {
  /**
   * @param {object} options as Device.open takes them, without `app`, and
   * @param {string[]} options.versions the addresses of the versions the reader uses, in the order they are shown
   * @param {(string | undefined)[]} options.storages what is on each of those versions' devices already
   * @param {{ days: number, note?: string }} [options.lastTime] for a reader who comes back
   * @param {string} options.record the folder for the record; the reader must not be told of it
   */
  static async start(options) {
    const session = new Session(options);
    await session.openVersion(1);
    return session;
  }

  constructor(options) {
    this.options = options;
    this.version = 0;
    this.task = 0;
    this.isRunning = false;
    this.pictureCount = 0;
    mkdirSync(options.record, { recursive: true });
    this.recordFile = join(options.record, 'actions.jsonl');
    this.scenes = new SceneFile(options.record);
    this.pressCount = 0;
    // Named for nothing, because the reader sees the path of every picture.
    this.pictures = mkdtempSync(join(tmpdir(), 'pictures-'));
  }

  note(entry) {
    appendFileSync(this.recordFile, `${JSON.stringify({ at: new Date().toISOString(), version: this.version, task: this.task, ...entry })}\n`);
  }

  async openVersion(number) {
    const { versions, storages, files } = this.options;
    if (number > versions.length) throw new Error('there is no other version');
    await this.device?.close();
    this.version = number;
    this.task = 0;
    // Each version is a device of its own, so that nothing done on one is met on the other.
    this.device = await Device.open({ ...this.options, app: versions[number - 1], storage: storages[number - 1], files: join(files, `device-${number}`), onTrouble: (text) => this.note({ action: 'trouble', text }) });
    this.note({ action: 'version opened', setup: this.options.setup, screen: this.device.page.viewportSize() });
  }

  // ─── What the reader does ─────────────────────────────────────────────

  /** A press of any kind: done, watched and recorded. Answers with what the reader notices. */
  async press(name, q) {
    const point = Number.isFinite(q.x) ? { x: q.x, y: q.y } : null;
    const changedBefore = this.device.watch.takeFrames().length > 0;
    this.options.dictionary.takeFetched();
    const before = await beforePress(this.device.page, point);
    this.pressCount++;
    if (this.device.setup.phone && before.under?.kind === 'control') this.scenes.add(this.pressCount, await sceneOfPress(this.device.page, before.under));
    this.pressedNow();
    const began = this.pressedAt;
    await this.hands[name](q);
    const seen = await this.device.watch.settled({
      began,
      pressed: this.pressedAt,
      saysWait: () => saysWait(this.device.page).catch(() => false),
    });
    const paths = seen.pictures.length > 0 ? this.savePictures(seen.pictures) : [await this.takePicture()];
    const answersFetched = this.options.dictionary.takeFetched();
    this.note({
      action: name,
      ...q,
      press: this.pressCount,
      pressed: before.under && { kind: before.under.kind, name: before.under.name, w: Math.round(before.under.w), h: Math.round(before.under.h) },
      changedAfterMs: seen.changedAfterMs,
      stillAfterMs: seen.stillAfterMs,
      changedOnItsOwnBefore: changedBefore,
      dictionaryAnswersFetched: answersFetched.length,
      ...(answersFetched.length > 0 && { dictionaryPagesFetched: answersFetched }),
      ...(await afterPress(this.device.page, before).catch(() => ({}))),
      pictures: paths,
    });
    // Answers that had to be fetched stand only in the record. Told of them, readers excused every slow definition, also
    // those that were slow on purpose (four of four, 25 Dec 2026).
    return [...(changedBefore ? ['Before you pressed, the screen had changed since you last looked at it.'] : []), toldToReader(seen, paths)].join('\n');
  }

  /** The finger or the mouse button comes up. */
  async lift() {
    this.pressedNow();
    await this.device.pointer.up();
  }

  /**
   * The moment the times count from. Noted before the press is sent: the browser says that it took a press only once the
   * app has dealt with it, and a slow app would then seem to answer at once.
   */
  pressedNow() {
    this.pressedAt = Date.now();
  }

  async holdAt({ x, y }, ms) {
    await this.device.pointer.down(x, y);
    await sleep(ms);
    await this.lift();
  }

  async slide({ x1, y1, x2, y2 }, holdMs) {
    const { pointer } = this.device;
    await pointer.down(x1, y1);
    if (holdMs > 0) await sleep(holdMs);
    await pointer.moveTo(x2, y2);
    await this.lift();
  }

  async click({ x, y }, button = 'left') {
    const { page, touch } = this.device;
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y, { button });
  }

  async scroll({ x, y, dy = SCROLL_PX }) {
    const { page, touch } = this.device;
    const { width, height } = page.viewportSize();
    const from = { x: x ?? width / 2, y: y ?? height / 2 };
    if (touch) return this.slide({ x1: from.x, y1: from.y, x2: from.x, y2: from.y - dy }, 0);
    await page.mouse.move(from.x, from.y);
    await page.mouse.wheel(0, dy);
  }

  async typeText(text) {
    for (const letter of this.options.invented?.typed(text) ?? text) {
      this.pressedNow();
      await this.device.page.keyboard.type(letter, { delay: TYPING_MS });
    }
  }

  async chooseFile({ x, y, name }) {
    const chooser = this.device.page.waitForEvent('filechooser', { timeout: CHOOSE_FILE_MS });
    // Answered below; without this, a press that opens no file picker would stop the tool.
    chooser.catch(() => {});
    await this.click({ x, y });
    // Only a name: the reader's files are in one folder, and nothing outside it is theirs.
    const picker = await chooser;
    this.pressedNow();
    await picker.setFiles(String(name).split(',').map((file) => join(this.device.options.files, basename(file))));
  }

  hands = {
    tap: (q) => this.click(q),
    click: (q) => this.click(q),
    rightclick: (q) => {
      if (this.device.touch) throw new Error('this device has no mouse');
      return this.click(q, 'right');
    },
    hold: (q) => this.holdAt(q, q.ms ?? HOLD_MS),
    slide: (q) => this.slide(q, 0),
    drag: (q) => this.slide(q, 0),
    holdslide: (q) => this.slide(q, HOLD_BEFORE_SLIDE_MS),
    down: (q) => this.device.pointer.down(q.x, q.y),
    move: (q) => this.device.pointer.moveTo(q.x, q.y),
    up: () => this.lift(),
    scroll: (q) => this.scroll(q),
    type: (q) => this.typeText(String(q.text ?? '')),
    key: (q) => this.device.page.keyboard.press(String(q.name)),
    choosefile: (q) => this.chooseFile(q),
    reopen: () => this.device.reopen(),
  };

  files() {
    return readdirSync(this.device.options.files);
  }

  startTask(number, note) {
    this.isRunning = true;
    this.task = number;
    return this.noteWithWords('task', { note });
  }

  say(text) {
    this.note({ action: 'say', text });
  }

  /** All that is left of this session for a reader who comes back (--returns). */
  remember(text) {
    this.remembered = text;
    this.note({ action: 'remember', text });
  }

  async done() {
    await this.noteWithWords('done');
    await this.leave();
    this.isRunning = false;
  }

  /** The device is put away as it is, for a session in which this reader comes back. */
  leave() {
    const { record, setup, language, theme, invented } = this.options;
    return putAway(record, this.version, this.device, { setup, language, theme, invented: invented?.folder, note: this.remembered });
  }

  async noteWithWords(action, more = {}) {
    this.note({ action, ...more, saved: await savedWords(this.device.page) });
  }

  async nextVersion() {
    await this.noteWithWords('version finished');
    await this.leave();
    await this.openVersion(this.version + 1);
    return this.takePicture();
  }

  // ─── Pictures ─────────────────────────────────────────────────────────

  picturePath(suffix = '') {
    return join(this.pictures, `${String(this.pictureCount).padStart(3, '0')}${suffix}.png`);
  }

  savePictures(pictures) {
    this.pictureCount++;
    return pictures.map(({ png }, i) => {
      const path = this.picturePath(pictures.length > 1 ? `-${i + 1}` : '');
      writeFileSync(path, Buffer.from(png, 'base64'));
      return path;
    });
  }

  /** The screen as it is now, or a part of it. */
  async takePicture(clip) {
    this.device.watch.takeFrames();
    this.pictureCount++;
    const path = this.picturePath();
    await this.device.page.screenshot({ path, ...(clip ? { clip } : {}) });
    return path;
  }

  async close() {
    this.options.dictionary.save();
    await this.device.close();
  }
}
