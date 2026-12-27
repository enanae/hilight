/** Who sits at the keyboard. */
export { HANDS } from '../thumb/phones.mjs';

const ALL_FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'];
/** Two-finger typists press with the index fingers, and Space with a thumb. Shift is held by whatever finger is free. */
const INDEX_ONLY = ['index', 'thumb'];

/**
 * hands: where each hand begins. "keys" is over the letters, with the index finger on F or J. "pointer" is on the mouse
 * or the trackpad, and that hand goes back there after every job. A hand that is not named takes no part.
 */
export const WAYS = {
  ten: { name: 'All fingers, both hands', short: 'All fingers', hands: { left: 'keys', right: 'keys' }, fingers: ALL_FINGERS },
  two: { name: 'Two fingers, both hands', short: 'Two fingers', hands: { left: 'keys', right: 'keys' }, fingers: INDEX_ONLY },
  rightOnMouse: { name: 'Left hand on the keys, right on the mouse', short: 'Right on mouse', hands: { left: 'keys', right: 'pointer' }, fingers: ALL_FINGERS },
  leftOnMouse: { name: 'Right hand on the keys, left on the mouse', short: 'Left on mouse', hands: { left: 'pointer', right: 'keys' }, fingers: ALL_FINGERS },
  rightOnly: { name: 'Only the right hand', short: 'Right only', hands: { right: 'keys' }, fingers: ALL_FINGERS },
  leftOnly: { name: 'Only the left hand', short: 'Left only', hands: { left: 'keys' }, fingers: ALL_FINGERS },
};

export const USUAL_READER = { way: 'ten', hand: 'usual', keyboard: 'laptop', layout: 'us' };
