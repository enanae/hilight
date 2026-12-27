/**
 * Hands on a keyboard, and what every press asks of their fingers and arms.
 *
 * A finger lies on a key and reaches for others near it. For a key further away the whole hand moves, and it stays there
 * until it is needed somewhere else. Which finger presses is settled in simulate.mjs.
 */
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'];
export const MUSCLES = [...FINGERS, 'arm'];

const HOME_KEYS = {
  left: { thumb: 'Space', index: 'KeyF', middle: 'KeyD', ring: 'KeyS', little: 'KeyA' },
  right: { thumb: 'Space', index: 'KeyJ', middle: 'KeyK', ring: 'KeyL', little: 'Semicolon' },
};
/** The fingers that hold Shift, Fn or ⌘: the ones at the sides of the hand. */
const HOLDING_FINGERS = ['little', 'thumb'];
/** The only keys a thumb presses: the ones below the letters, beside Space. */
const THUMB_KEYS = new Set(['Space', 'Fn', 'MetaLeft', 'MetaRight']);
/** As far as from the letters to a mouse beside the keyboard: what armLoad is for. */
const FAR_MM = 300;
const SHORTEST_MOVE = 1 / 3;

const canPress = (finger, place) => finger !== 'thumb' || THUMB_KEYS.has(place);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const strengthFactor = (finger, numbers) => ({ ring: numbers.ringFactor, little: numbers.littleFactor })[finger] ?? 1;

/** Load × time, added up over the muscles. */
export const effortOf = (work) => work.reduce((sum, w) => sum + w.seconds * MUSCLES.reduce((all, m) => all + (w[m] ?? 0), 0), 0);
/** The effort of one press with the index finger on the key it lies on: the unit of the reports. */
export const easyPress = (numbers) => numbers.pressLoad * numbers.pressSeconds;

export class Hand {
  constructor(side, startsAt, { keyboard, handMm, fingers, numbers }) {
    Object.assign(this, { side, keyboard, handMm, fingers, numbers });
    this.home = Object.fromEntries(FINGERS.map((f) => [f, keyboard.places.get(HOME_KEYS[side][f])]));
    /** How far the hand is from its place over the letters. */
    this.start = startsAt === 'pointer' ? { x: keyboard.pointer.x - this.home.middle.x, y: keyboard.pointer.y - this.home.middle.y } : { x: 0, y: 0 };
    this.offset = this.start;
    this.goesBack = startsAt === 'pointer';
    /** The load × time that every finger and the arm have had so far. */
    this.done = Object.fromEntries(MUSCLES.map((m) => [m, 0]));
  }

  liesAt(finger) {
    return { x: this.home[finger].x + this.offset.x, y: this.home[finger].y + this.offset.y };
  }

  moveWork(mm) {
    const { homingSeconds, armLoad } = this.numbers;
    return { seconds: homingSeconds, arm: armLoad * Math.min(1, Math.max(SHORTEST_MOVE, mm / FAR_MM)) };
  }

  /** The hand's way to a key with one finger: no way at all when the finger reaches it from where the hand is. */
  wayTo(key, finger) {
    const mm = distance(this.liesAt(finger), key);
    if (mm <= this.numbers.reachWithoutMoving * this.handMm) return { reachMm: mm, work: [], offset: this.offset };
    const offset = { x: key.x - this.home[finger].x, y: key.y - this.home[finger].y };
    return { reachMm: 0, work: [this.moveWork(distance(offset, this.offset))], offset };
  }

  pressWork(finger, reachMm, factor = 1) {
    const { pressLoad, pressSeconds, reachPerMm } = this.numbers;
    return { seconds: pressSeconds, [finger]: pressLoad * strengthFactor(finger, this.numbers) * (1 + reachPerMm * reachMm) * factor };
  }

  /** Every way this hand can press one key. */
  waysToPress(place) {
    const key = this.keyboard.places.get(place);
    return this.fingers.filter((f) => canPress(f, place)).map((finger) => {
      const way = this.wayTo(key, finger);
      return { hand: this, moved: way.work.length > 0, offset: way.offset, work: [...way.work, this.pressWork(finger, way.reachMm)] };
    });
  }

  /** Every way this hand can hold one key down while the other hand presses. */
  waysToHold(place) {
    const key = this.keyboard.places.get(place);
    const { holdLoad, holdSeconds } = this.numbers;
    return HOLDING_FINGERS.filter((f) => canPress(f, place)).map((finger) => {
      const way = this.wayTo(key, finger);
      return { hand: this, finger, moved: way.work.length > 0, offset: way.offset, work: [...way.work, { seconds: holdSeconds, [finger]: holdLoad * strengthFactor(finger, this.numbers) }] };
    });
  }

  /** Every way this hand can hold one key and press another by itself. None when they are too far apart. */
  waysToDoBoth(held, pressed) {
    const [from, to] = [this.keyboard.places.get(held), this.keyboard.places.get(pressed)];
    const { spanPerHand, sameHandFactor } = this.numbers;
    if (distance(from, to) > spanPerHand * this.handMm) return [];
    return this.waysToHold(held).flatMap((hold) => {
      const lies = (finger) => ({ x: this.home[finger].x + hold.offset.x, y: this.home[finger].y + hold.offset.y });
      const pressing = FINGERS.filter((f) => f !== hold.finger && canPress(f, pressed));
      return pressing.map((finger) => ({ ...hold, work: [...hold.work, this.pressWork(finger, distance(lies(finger), to), sameHandFactor)] }));
    });
  }

  /** Does its part of a press: the hand is then where that took it. */
  make({ offset, work }) {
    this.offset = offset;
    for (const w of work) for (const m of MUSCLES) this.done[m] += w.seconds * (w[m] ?? 0);
  }

  /** After a job, a hand that belongs on the mouse goes back to it. */
  goBack() {
    if (!this.goesBack || this.offset === this.start) return [];
    const work = [this.moveWork(distance(this.offset, this.start))];
    this.make({ offset: this.start, work });
    return work;
  }
}

/** Every way these hands can make a stroke: a key alone, or one held while another is pressed. Each a list of parts, one a hand. */
export function waysToStroke(hands, { held, pressed }) {
  if (!held) return hands.flatMap((hand) => hand.waysToPress(pressed)).map((part) => [part]);
  const alone = hands.flatMap((hand) => hand.waysToDoBoth(held, pressed)).map((part) => [part]);
  const together = hands.flatMap((holding) =>
    hands.filter((h) => h !== holding).flatMap((pressing) => holding.waysToHold(held).flatMap((hold) => pressing.waysToPress(pressed).map((press) => [hold, press]))));
  return [...alone, ...together];
}
