/**
 * An Android emulator's screen for the probes (server.mjs with --device Android…): its picture, its two ways up, and
 * real input. simctl gives an iPhone no fingers, so its probes press with made-up events; adb gives an Android device
 * real taps, swipes, keys and typing, with the keyboard, Chrome's own gestures and the Back button.
 */
import { execFile, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const adb = (...command) => new Promise((done, fail) => execFile('adb', ['shell', ...command], { encoding: 'utf8' }, (error, out) => (error ? fail(error) : done(out))));

export function shootAndroid(path) {
  writeFileSync(path, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 }));
}

let sideways = false;
/** Turns the device a quarter, and back the next time. */
export async function turnAndroid() {
  sideways = !sideways;
  await adb('settings', 'put', 'system', 'accelerometer_rotation', '0');
  await adb('settings', 'put', 'system', 'user_rotation', sideways ? '1' : '0');
}

const KEYS = { back: 'KEYCODE_BACK', home: 'KEYCODE_HOME', enter: 'KEYCODE_ENTER' };
const whole = (value) => String(Math.round(Number(value) || 0));

/** A finger's or a key's input, from a probe's request: do=tap|hold|swipe|key|text. Places are in the screen's own pixels. */
export async function inputAndroid(ask) {
  const at = (name) => whole(ask.get(name));
  const kind = ask.get('do');
  if (kind === 'tap') await adb('input', 'tap', at('x'), at('y'));
  else if (kind === 'hold') await adb('input', 'swipe', at('x'), at('y'), at('x'), at('y'), at('ms'));
  else if (kind === 'swipe') await adb('input', 'swipe', at('x'), at('y'), at('x2'), at('y2'), at('ms'));
  else if (kind === 'key' && KEYS[ask.get('key')]) await adb('input', 'keyevent', KEYS[ask.get('key')]);
  else if (kind === 'text') await adb('input', 'text', (ask.get('text') ?? '').replace(/[^a-z0-9]/gi, ''));
}
