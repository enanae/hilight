/**
 * The keyboards the simulation knows: where the middle of every key is, in mm, x from the left edge and y down from the
 * row of digits. Keys are named by their place, as browsers name them (event.code), whatever is printed on them.
 *
 * A standard keyboard has 19 mm from key to key, and its rows are shifted by a quarter, a half and one key. Where the
 * arrows, the trackpad and the mouse are differs between makers: the places here are typical and assumed.
 */

/** Rows of keys: how many key widths from the left edge the first one's middle is, how many rows down, and the keys. */
const LETTER_ROWS = [
  [0.5, 0, ['Backquote', ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => `Digit${d}`), 'Minus', 'Equal', 'Backspace']],
  [2, 1, [...'QWERTYUIOP'].map((l) => `Key${l}`).concat('BracketLeft', 'BracketRight')],
  [2.25, 2, [...'ASDFGHJKL'].map((l) => `Key${l}`).concat('Semicolon', 'Quote', 'Backslash', 'Enter')],
  [1.75, 3, ['IntlBackslash', ...[...'ZXCVBNM'].map((l) => `Key${l}`), 'Comma', 'Period', 'Slash']],
];
const SINGLE_KEYS = { Tab: [0.75, 1], ShiftLeft: [0.6, 3], ShiftRight: [13.6, 3], Space: [6.5, 4] };

/** The places of a set of rows and single keys, in key widths. */
const placesOf = (rows, single) =>
  new Map([...rows.flatMap(([x, y, keys]) => keys.map((key, i) => [key, [x + i, y]])), ...Object.entries(single)]);

const LETTERS = placesOf(LETTER_ROWS, SINGLE_KEYS);

/** Arrows as an upside-down T, `x` and `y` being the place of the arrow down. */
const arrows = (x, y, rowStep = 1) => ({ ArrowLeft: [x - 1, y], ArrowDown: [x, y], ArrowRight: [x + 1, y], ArrowUp: [x, y - rowStep] });
/** On a laptop, up and down share the height of one key. */
const SHARED_KEY = 0.5;

const numberPad = (x) => placesOf([[x, 3, ['Numpad1', 'Numpad2', 'Numpad3']], [x, 2, ['Numpad4', 'Numpad5', 'Numpad6']], [x, 1, ['Numpad7', 'Numpad8', 'Numpad9']]], {});

/** The right half of a split keyboard stands this many key widths further to the right. */
const SPLIT_GAP = 5;
const RIGHT_HALF = new Set(['Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'Backspace', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Backslash', 'Enter', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash', 'ShiftRight']);
const splitApart = (places) => new Map([...places].map(([key, [x, y]]) => [key, [x + (RIGHT_HALF.has(key) ? SPLIT_GAP : 0), y]]));

/**
 * through: keys that this keyboard lacks, and the two that are pressed together in their place.
 * pointer: where the hand is that holds the mouse or lies on the trackpad.
 */
const KEYBOARDS_IN_KEYS = {
  laptop: { name: 'Laptop', keys: [LETTERS, { Escape: [0.5, -1], ...arrows(13.5, 4.25, SHARED_KEY) }], pointer: [6.8, 6.8] },
  full: { name: 'Full size, with number pad', keys: [LETTERS, { Escape: [0.5, -1.5], ...arrows(17.25, 4) }, numberPad(20)], pointer: [26, 2.5] },
  short: { name: 'Without number pad', keys: [LETTERS, { Escape: [0.5, -1.5], ...arrows(17.25, 4) }], pointer: [22, 2.5] },
  small: {
    name: 'Small, without arrow keys',
    keys: [new Map([...LETTERS].filter(([key]) => key !== 'Backquote')), { Escape: [0.5, 0], Fn: [12.4, 4] }],
    through: { ArrowUp: ['Fn', 'KeyI'], ArrowLeft: ['Fn', 'KeyJ'], ArrowDown: ['Fn', 'KeyK'], ArrowRight: ['Fn', 'KeyL'] },
    pointer: [18.5, 2.5],
  },
  split: { name: 'Split in two halves', keys: [splitApart(LETTERS), { Escape: [0.5, -1], ...arrows(13.5 + SPLIT_GAP, 4.25) }], pointer: [23.5, 2.5] },
  tablet: {
    name: 'Tablet, without Esc',
    keyMm: 17.5,
    keys: [LETTERS, { MetaLeft: [3.3, 4], MetaRight: [9.6, 4], ...arrows(12.5, 4.25, SHARED_KEY) }],
    through: { Escape: ['Meta', 'Period'] },
    pointer: [6.8, 6.3],
  },
};

const STANDARD_KEY_MM = 19;

/** One keyboard with its places in mm. */
function inMm({ name, keys, through = {}, pointer, keyMm = STANDARD_KEY_MM }) {
  const toMm = ([x, y]) => ({ x: x * keyMm, y: y * keyMm });
  const places = new Map(keys.flatMap((part) => (part instanceof Map ? [...part] : Object.entries(part))).map(([key, at]) => [key, toMm(at)]));
  return { name, keyMm, places, through, pointer: toMm(pointer) };
}

export const KEYBOARDS = Object.fromEntries(Object.entries(KEYBOARDS_IN_KEYS).map(([id, keyboard]) => [id, inMm(keyboard)]));

/** The keys that can be held for Shift, ⌘ or Fn, as far as the keyboard has them. */
export function heldKeysFor(modifier, keyboard) {
  return [modifier, `${modifier}Left`, `${modifier}Right`].filter((key) => keyboard.places.has(key));
}
