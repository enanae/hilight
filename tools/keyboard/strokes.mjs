/**
 * Which keys a reader has to press for something, on their keyboard and in their country's layout.
 *
 * A letter is wherever the layout has it, and on a keyboard without Latin letters it is at the place it has on a US
 * keyboard: HiLight's own rule (keyOf in src/app/action-keys.ts), which is asked here and not written down again.
 * A digit is a place, whatever the key types. A sign such as + is wherever the layout has it, with Shift or without.
 */
import { keyOf } from '../../src/app/action-keys.ts';
import { heldKeysFor } from './keyboards.mjs';
import LAYOUTS from './layouts.json' with { type: 'json' };

export { LAYOUTS };

const isLetter = (key) => /^[A-Z]$/.test(key);
const pressName = ({ place, shift }) => (shift ? `Shift+${place}` : place);
const isSign = (key) => key.length === 1 && !isLetter(key);

/** The places that count as `key` in this layout, each with whether Shift is held. */
function placesFor(key, layout) {
  if (/^Digit\d$/.test(key)) return [{ place: key }, { place: key.replace('Digit', 'Numpad') }];
  if (!isLetter(key) && !isSign(key)) return [{ place: key }];
  const typed = Object.entries(LAYOUTS[layout].keys);
  if (isLetter(key)) return typed.filter(([code, [alone]]) => keyOf({ key: alone, code }).toUpperCase() === key).map(([place]) => ({ place }));
  return typed.flatMap(([place, characters]) => characters.flatMap((character, shift) => (character === key ? [{ place, shift: shift === 1 }] : [])));
}

/** The held key's choices and the pressed key, for one place on this keyboard. Empty when the keyboard has no such key. */
function onKeyboard({ place, shift }, keyboard) {
  const [modifier, other] = keyboard.through[place] ?? [];
  if (modifier && shift) return [];
  const pressed = modifier ? other : place;
  if (!keyboard.places.has(pressed)) return [];
  if (!modifier && !shift) return [{ pressed }];
  return heldKeysFor(modifier ?? 'Shift', keyboard).map((held) => ({ held, pressed }));
}

/**
 * Every way to make a press of a design: `[{ held?, pressed }]`. And `taken`, the places where the layout has the sign
 * but the design uses that key for something else, so that the reader gets something they did not ask for.
 */
export function strokesFor(press, { keyboard, layout, claimed = [] }) {
  const wanted = press.keys.flatMap((key) => placesFor(key, layout).map((p) => ({ ...p, shift: p.shift || press.shift, isSign: isSign(key) })));
  const free = wanted.filter((p) => !(p.isSign && claimed.includes(pressName(p))));
  return { strokes: free.flatMap((p) => onKeyboard(p, keyboard)), taken: wanted.filter((p) => !free.includes(p)).map((p) => p.place) };
}
