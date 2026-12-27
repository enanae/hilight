/**
 * How strain builds up in a muscle while it works and goes away while it rests.
 *
 * This is the published "three-compartment" model of tiring (Frey-Law et al. 2012), with the faster recovery at rest
 * that was added in 2018 (Looft et al.). A muscle is seen as three parts: working, tired and rested. The working part
 * becomes tired at the rate `tireRate`, and the tired part recovers at the rate `recoverRate`, which is `restRecovery`
 * times faster when the muscle does nothing at all.
 *
 * While the load stays the same, the tired part follows a simple curve, so it is worked out exactly and not step by step.
 */

/** The tired part (0 to 1) after `seconds` at `load`, starting from `tired`. */
export function tiredAfter(tired, load, seconds, numbers) {
  if (load === 0) return tired * Math.exp(-numbers.recoverRate * numbers.restRecovery * seconds);
  // What is tired cannot work, so a muscle can never give more than the rest of it.
  const given = Math.min(load, 1 - tired);
  const levelsOutAt = (numbers.tireRate * given) / numbers.recoverRate;
  return levelsOutAt + (tired - levelsOutAt) * Math.exp(-numbers.recoverRate * seconds);
}

/** For how many seconds a rested muscle can hold `load` (a share of its full strength). Infinity when it never gives in. */
export function secondsHeld(load, numbers) {
  const levelsOutAt = (numbers.tireRate * load) / numbers.recoverRate;
  const givesInAt = 1 - load;
  return levelsOutAt <= givesInAt ? Infinity : -Math.log(1 - givesInAt / levelsOutAt) / numbers.recoverRate;
}
